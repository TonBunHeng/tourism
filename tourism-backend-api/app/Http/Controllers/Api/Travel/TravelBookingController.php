<?php

namespace App\Http\Controllers\Api\Travel;

use App\Http\Controllers\Controller;
use App\Http\Requests\Travel\CancelBookingRequest;
use App\Http\Requests\Travel\StoreBookingRequest;
use App\Http\Resources\BookingResource;
use App\Models\Booking;
use App\Models\Business;
use App\Models\BusinessService;
use App\Models\Notification;
use App\Models\Refund;
use App\Models\User;
use App\Services\AuditLogger;
use App\Services\BookingEngineService;
use App\Services\RefundService;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

class TravelBookingController extends Controller
{
    use ApiResponse;

    protected BookingEngineService $bookingEngine;
    protected RefundService $refundService;

    public function __construct(BookingEngineService $bookingEngine, RefundService $refundService)
    {
        $this->bookingEngine = $bookingEngine;
        $this->refundService = $refundService;
    }

    /**
     * List authenticated traveler's bookings.
     */
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();

        $query = Booking::with([
            'business.province',
            'business.category',
            'business.images',
            'service',
            'items',
            'assignments.assignedUser',
            'payments',
            'invoices',
            'refunds',
        ])->where('user_id', $user->id);

        if ($status = $request->input('status')) {
            if ($status !== 'all') {
                $query->where('status', $status);
            }
        }

        // Tickets: bookings whose entry voucher is valid (same rule as the app's booking detail).
        if ($request->boolean('tickets')) {
            $query->whereNotNull('qr_code_token')
                ->whereNotIn('status', [
                    Booking::STATUS_CANCELLED,
                    Booking::STATUS_REJECTED,
                    Booking::STATUS_EXPIRED,
                    Booking::STATUS_REFUND_PENDING,
                    Booking::STATUS_REFUNDED,
                ])
                ->where(function ($q) {
                    $q->whereIn('status', [Booking::STATUS_CONFIRMED, Booking::STATUS_IN_PROGRESS])
                        ->orWhere('payment_status', Booking::PAYMENT_PAID);
                });
        }

        if ($type = $request->input('booking_type')) {
            $query->where('booking_type', $type);
        }

        if ($paymentStatus = $request->input('payment_status')) {
            $query->where('payment_status', $paymentStatus);
        }

        if ($businessId = $request->input('business_id')) {
            $query->where('business_id', $businessId);
        }

        if ($dateFrom = $request->input('date_from')) {
            $query->whereDate('booking_date', '>=', $dateFrom);
        }

        if ($dateTo = $request->input('date_to')) {
            $query->whereDate('booking_date', '<=', $dateTo);
        }

        if ($search = $request->input('search')) {
            $query->where(function ($q) use ($search) {
                $q->where('booking_reference', 'like', "%{$search}%")
                  ->orWhereHas('business', function ($bq) use ($search) {
                      $bq->where('name', 'like', "%{$search}%");
                  });
            });
        }

        $sort = $request->input('sort', 'latest');
        match ($sort) {
            'date_asc' => $query->orderBy('booking_date', 'asc')->orderBy('booking_time', 'asc'),
            'date_desc' => $query->orderBy('booking_date', 'desc')->orderBy('booking_time', 'desc'),
            'oldest' => $query->oldest(),
            default => $query->latest(),
        };

        $perPage = min((int) $request->input('per_page', 15), 50);
        $bookings = $query->paginate($perPage);

        $statistics = [
            'total' => Booking::where('user_id', $user->id)->count(),
            'pending' => Booking::where('user_id', $user->id)->whereIn('status', [Booking::STATUS_PENDING, Booking::STATUS_AWAITING_PAYMENT, Booking::STATUS_PENDING_CONFIRMATION])->count(),
            'confirmed' => Booking::where('user_id', $user->id)->where('status', Booking::STATUS_CONFIRMED)->count(),
            'completed' => Booking::where('user_id', $user->id)->where('status', Booking::STATUS_COMPLETED)->count(),
            'cancelled' => Booking::where('user_id', $user->id)->where('status', Booking::STATUS_CANCELLED)->count(),
            'refunded' => Booking::where('user_id', $user->id)->whereIn('status', [Booking::STATUS_REFUND_PENDING, Booking::STATUS_REFUNDED])->count(),
        ];

        return $this->successResponse([
            'bookings' => BookingResource::collection($bookings),
            'statistics' => $statistics,
            'pagination' => [
                'current_page' => $bookings->currentPage(),
                'last_page' => $bookings->lastPage(),
                'per_page' => $bookings->perPage(),
                'total' => $bookings->total(),
            ],
        ], 'Travel bookings retrieved successfully.');
    }

    /**
     * Create a new booking using the Centralized Booking Engine.
     */
    public function store(Request $request, ?int $id = null): JsonResponse
    {
        $user = auth('sanctum')->user() ?? $request->user();

        // Guest booking fallback if not logged in
        if (!$user) {
            $customerEmail = $request->input('customer_email') ?: 'guest.' . time() . '@angkorverses.kh';
            $customerName  = $request->input('customer_name') ?: 'Guest Explorer';
            $customerPhone = $request->input('customer_phone');

            $user = User::where('email', $customerEmail)->first();
            if (!$user) {
                $user = User::create([
                    'name'          => $customerName,
                    'email'         => $customerEmail,
                    'phone'         => $customerPhone,
                    'password_hash' => Hash::make(Str::random(16)),
                    'role'          => User::ROLE_USER,
                    'status'        => 'Active',
                    'verified'      => false,
                ]);
            }
        }

        $businessId = $id ?? $request->input('business_id');
        if (!$businessId) {
            $fallbackBiz = Business::where('status', 'active')->first();
            $businessId = $fallbackBiz?->id;
        }

        if (!$businessId) {
            return $this->errorResponse('A valid business_id is required.', 422);
        }

        $business = Business::find($businessId);
        if (!$business) {
            $business = Business::where('status', 'active')->first();
            if (!$business) {
                return $this->errorResponse('Business not found or no active operators available.', 404);
            }
        }

        if ($business->verification_status && $business->verification_status !== 'approved') {
            return $this->errorResponse('This business is not approved to accept bookings.', 400);
        }

        if ($business->status !== 'active') {
            return $this->errorResponse('This business is currently inactive.', 400);
        }

        if ($user && $business->owner_id === $user->id) {
            return $this->errorResponse('You cannot book your own business.', 422);
        }

        try {
            $booking = $this->bookingEngine->createBooking($user, $business, $request->all());

            $booking->load([
                'business.province',
                'business.category',
                'business.images',
                'service',
                'items',
                'assignments.assignedUser',
                'payments',
                'invoices',
            ]);

            return $this->createdResponse(new BookingResource($booking), 'Booking reservation placed successfully.');
        } catch (\InvalidArgumentException $e) {
            return $this->errorResponse($e->getMessage(), 422);
        } catch (\Exception $e) {
            return $this->errorResponse('Failed to create booking: ' . $e->getMessage(), 500);
        }
    }

    /**
     * Show traveler's booking details.
     */
    public function show(Request $request, int|string $id): JsonResponse
    {
        $user = $request->user();

        $booking = Booking::with([
            'business.province',
            'business.category',
            'business.images',
            'service',
            'items',
            'assignments.assignedUser',
            'payments',
            'invoices',
            'refunds',
            'statusHistory.changedBy',
        ])->find($id);

        if (!$booking) {
            return $this->errorResponse('Booking not found.', 404);
        }

        if ($user && $booking->user_id !== $user->id && !$user->isAdmin()) {
            return $this->errorResponse('Unauthorized to view this booking.', 403);
        }

        return $this->successResponse(new BookingResource($booking), 'Booking details retrieved successfully.');
    }

    /**
     * Cancel a traveler's booking.
     */
    public function cancel(CancelBookingRequest $request, int|string $id): JsonResponse
    {
        $user = $request->user();
        $booking = Booking::with(['business', 'service'])->find($id);

        if (!$booking) {
            return $this->errorResponse('Booking not found.', 404);
        }

        if ($booking->user_id !== $user->id && !$user->isAdmin()) {
            return $this->errorResponse('Unauthorized to cancel this booking.', 403);
        }

        if (!$booking->canBeCancelled()) {
            return $this->errorResponse("This booking cannot be cancelled because its status is already '{$booking->status}'.", 422);
        }

        $reason = $request->input('cancellation_reason') ?: 'Cancelled by traveler';
        $booking->transitionToStatus(Booking::STATUS_CANCELLED, $user->id, $reason);

        // Notify Business Owner
        if ($booking->business && $booking->business->owner_id) {
            Notification::createNotification([
                'user_id' => $booking->business->owner_id,
                'type' => 'booking_cancelled',
                'category' => 'Booking',
                'title' => 'Booking Cancelled',
                'description' => "Booking (#{$booking->booking_reference}) was cancelled by {$booking->customer_name}.",
                'link' => "/business/bookings",
                'data' => [
                    'booking_id' => $booking->id,
                    'booking_reference' => $booking->booking_reference,
                    'cancellation_reason' => $reason,
                ],
            ]);
        }

        $booking->load(['business.province', 'business.category', 'business.images', 'service', 'items']);

        return $this->successResponse(new BookingResource($booking), 'Booking cancelled successfully.');
    }

    /**
     * Request a refund for a paid booking according to policy.
     */
    public function refundRequest(Request $request, int|string $id): JsonResponse
    {
        $user = $request->user();
        $booking = Booking::with('business')->find($id);

        if (!$booking) {
            return $this->errorResponse('Booking not found.', 404);
        }

        if ($booking->user_id !== $user->id && !$user->isAdmin()) {
            return $this->errorResponse('Unauthorized to request refund for this booking.', 403);
        }

        if ((float) $booking->paid_amount <= 0) {
            return $this->errorResponse('No payments have been recorded for this booking to refund.', 422);
        }

        $reason = $request->input('reason', 'Traveler requested cancellation and refund');

        try {
            $refund = $this->refundService->requestRefund($booking, $user, $reason);

            return $this->successResponse([
                'refund' => $refund,
                'booking' => new BookingResource($booking->fresh([
                    'business',
                    'service',
                    'items',
                    'payments',
                    'refunds',
                ])),
            ], 'Refund request submitted successfully. It will be reviewed by the host.');
        } catch (\Exception $e) {
            return $this->errorResponse('Failed to request refund: ' . $e->getMessage(), 500);
        }
    }

    /**
     * Retrieve digital booking voucher & QR token details.
     */
    public function voucher(Request $request, int|string $id): JsonResponse
    {
        $user = $request->user();
        $booking = Booking::with(['business.province', 'service', 'items', 'assignments.assignedUser', 'invoices'])
            ->find($id);

        if (!$booking) {
            return $this->errorResponse('Booking voucher not found.', 404);
        }

        if ($user && $booking->user_id !== $user->id && !$user->isAdmin()) {
            return $this->errorResponse('Unauthorized to access this voucher.', 403);
        }

        return $this->successResponse([
            'voucher' => [
                'booking_reference' => $booking->booking_reference,
                'qr_code_token' => $booking->qr_code_token,
                'business_name' => $booking->business?->name,
                'business_address' => $booking->business?->address,
                'business_phone' => $booking->business?->phone,
                'customer_name' => $booking->customer_name,
                'booking_date' => $booking->booking_date?->format('Y-m-d'),
                'booking_time' => $booking->booking_time,
                'check_in_date' => $booking->check_in_date?->format('Y-m-d'),
                'check_out_date' => $booking->check_out_date?->format('Y-m-d'),
                'guests' => $booking->number_of_guests,
                'booking_type' => $booking->booking_type,
                'status' => $booking->status,
                'payment_status' => $booking->payment_status,
                'total_price' => $booking->total_price,
                'paid_amount' => $booking->paid_amount,
                'operational_status' => $booking->operational_status,
                'items' => $booking->items,
                'qr_scanned_at' => $booking->qr_scanned_at?->toIso8601String(),
            ]
        ], 'Booking voucher generated successfully.');
    }

    /**
     * Get business service inventory for hotels, restaurants, tours, transport, tickets.
     */
    public function inventory(int|string $id): JsonResponse
    {
        $business = Business::with([
            'rooms' => fn ($q) => $q->where('is_active', true),
            'tables' => fn ($q) => $q->where('is_available', true),
            'vehicles' => fn ($q) => $q->where('is_active', true),
            'tickets' => fn ($q) => $q->where('is_active', true),
            'services' => fn ($q) => $q->where('is_available', true),
        ])->find($id);

        if (!$business) {
            return $this->errorResponse('Business not found.', 404);
        }

        return $this->successResponse([
            'business_id' => $business->id,
            'name' => $business->name,
            'rooms' => $business->rooms,
            'tables' => $business->tables,
            'vehicles' => $business->vehicles,
            'tickets' => $business->tickets,
            'services' => $business->services,
        ], 'Business inventory retrieved.');
    }
}
