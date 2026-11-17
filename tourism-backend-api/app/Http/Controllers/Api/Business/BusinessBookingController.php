<?php

namespace App\Http\Controllers\Api\Business;

use App\Http\Controllers\Controller;
use App\Http\Requests\Business\UpdateBookingStatusRequest;
use App\Http\Resources\BookingResource;
use App\Models\Booking;
use App\Models\Business;
use App\Models\Notification;
use App\Models\Refund;
use App\Models\User;
use App\Services\AuditLogger;
use App\Services\RefundService;
use App\Services\StaffAssignmentService;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class BusinessBookingController extends Controller
{
    use ApiResponse;

    protected StaffAssignmentService $assignmentService;
    protected RefundService $refundService;

    public function __construct(StaffAssignmentService $assignmentService, RefundService $refundService)
    {
        $this->assignmentService = $assignmentService;
        $this->refundService = $refundService;
    }

    /**
     * List all bookings for businesses owned or staffed by the authenticated user.
     */
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();

        $query = Booking::with([
            'business.province',
            'business.category',
            'business.images',
            'service',
            'user',
            'items',
            'assignments.assignedUser',
            'payments',
            'invoices',
            'refunds',
        ]);

        if (!$user->isAdmin()) {
            $query->whereHas('business', function ($q) use ($user) {
                $q->where('owner_id', $user->id)
                  ->orWhereHas('members', fn ($mq) => $mq->where('user_id', $user->id)->where('is_active', true));
            });
        }

        if ($businessId = $request->input('business_id')) {
            $query->where('business_id', $businessId);
        }

        if ($status = $request->input('status')) {
            if ($status !== 'all') {
                $query->where('status', $status);
            }
        }

        if ($opStatus = $request->input('operational_status')) {
            $query->where('operational_status', $opStatus);
        }

        if ($bookingType = $request->input('booking_type')) {
            $query->where('booking_type', $bookingType);
        }

        if ($paymentStatus = $request->input('payment_status')) {
            $query->where('payment_status', $paymentStatus);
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
                  ->orWhere('customer_name', 'like', "%{$search}%")
                  ->orWhere('customer_email', 'like', "%{$search}%")
                  ->orWhere('customer_phone', 'like', "%{$search}%")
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

        return $this->successResponse([
            'bookings' => BookingResource::collection($bookings),
            'pagination' => [
                'current_page' => $bookings->currentPage(),
                'last_page' => $bookings->lastPage(),
                'per_page' => $bookings->perPage(),
                'total' => $bookings->total(),
            ],
        ], 'Business bookings retrieved successfully.');
    }

    /**
     * List bookings for a specific owned business.
     */
    public function businessBookings(Request $request, int|string $id): JsonResponse
    {
        $user = $request->user();
        $business = Business::find($id);

        if (!$business) {
            return $this->errorResponse('Business not found.', 404);
        }

        if (!$business->isOwnerOrMember($user) && !$user->isAdmin()) {
            return $this->errorResponse('Unauthorized to view bookings for this business.', 403);
        }

        $query = Booking::with(['service', 'user', 'items', 'assignments.assignedUser', 'payments'])
            ->where('business_id', $business->id);

        if ($status = $request->input('status')) {
            $query->where('status', $status);
        }

        $perPage = min((int) $request->input('per_page', 15), 50);
        $bookings = $query->latest()->paginate($perPage);

        return $this->successResponse([
            'business' => [
                'id' => $business->id,
                'name' => $business->name,
                'slug' => $business->slug,
            ],
            'bookings' => BookingResource::collection($bookings),
            'pagination' => [
                'current_page' => $bookings->currentPage(),
                'last_page' => $bookings->lastPage(),
                'per_page' => $bookings->perPage(),
                'total' => $bookings->total(),
            ],
        ], "Bookings for business '{$business->name}' retrieved successfully.");
    }

    /**
     * Show booking details for a business owner or staff.
     */
    public function show(Request $request, int|string $id): JsonResponse
    {
        $user = $request->user();

        $booking = Booking::with([
            'business.province',
            'business.category',
            'business.images',
            'service',
            'user',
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

        if (!$booking->business->isOwnerOrMember($user) && !$user->isAdmin()) {
            return $this->errorResponse('Unauthorized to view this booking.', 403);
        }

        return $this->successResponse(new BookingResource($booking), 'Booking details retrieved successfully.');
    }

    /**
     * Confirm a booking request.
     */
    public function confirm(Request $request, int|string $id): JsonResponse
    {
        $user = $request->user();
        $booking = Booking::with(['business', 'service', 'user'])->find($id);

        if (!$booking) {
            return $this->errorResponse('Booking not found.', 404);
        }

        if (!$booking->business->isOwnerOrMember($user) && !$user->isAdmin()) {
            return $this->errorResponse('Unauthorized to manage this booking.', 403);
        }

        if (!$booking->canBeConfirmed()) {
            return $this->errorResponse("Booking cannot be confirmed. Current status: '{$booking->status}'.", 422);
        }

        $booking->transitionToStatus(Booking::STATUS_CONFIRMED, $user->id, 'Confirmed by business host');

        // Notify Traveler
        Notification::createNotification([
            'user_id' => $booking->user_id,
            'type' => 'booking_confirmed',
            'category' => 'Booking',
            'title' => 'Booking Confirmed!',
            'description' => "Your booking (#{$booking->booking_reference}) for {$booking->business->name} has been confirmed!",
            'link' => "/bookings",
            'data' => [
                'booking_id' => $booking->id,
                'booking_reference' => $booking->booking_reference,
            ],
        ]);

        $booking->load(['business.province', 'service', 'user', 'items', 'assignments.assignedUser', 'payments']);

        return $this->successResponse(new BookingResource($booking), 'Booking confirmed successfully.');
    }

    /**
     * Reject a booking request.
     */
    public function reject(Request $request, int|string $id): JsonResponse
    {
        $user = $request->user();
        $booking = Booking::with(['business', 'service', 'user'])->find($id);

        if (!$booking) {
            return $this->errorResponse('Booking not found.', 404);
        }

        if (!$booking->business->isOwnerOrMember($user) && !$user->isAdmin()) {
            return $this->errorResponse('Unauthorized to manage this booking.', 403);
        }

        if (!$booking->canBeRejected()) {
            return $this->errorResponse("This booking cannot be rejected because its status is '{$booking->status}'.", 422);
        }

        $reason = $request->input('rejection_reason') ?: 'Declined by host due to availability.';
        $booking->transitionToStatus(Booking::STATUS_REJECTED, $user->id, $reason);

        // Notify Traveler
        Notification::createNotification([
            'user_id' => $booking->user_id,
            'type' => 'booking_rejected',
            'category' => 'Booking',
            'title' => 'Booking Declined',
            'description' => "Your booking (#{$booking->booking_reference}) for {$booking->business->name} was declined: {$reason}",
            'link' => "/bookings",
            'data' => [
                'booking_id' => $booking->id,
                'rejection_reason' => $reason,
            ],
        ]);

        $booking->load(['business.province', 'service', 'user', 'items']);

        return $this->successResponse(new BookingResource($booking), 'Booking rejected successfully.');
    }

    /**
     * Mark booking as completed.
     */
    public function complete(Request $request, int|string $id): JsonResponse
    {
        $user = $request->user();
        $booking = Booking::with(['business', 'service', 'user'])->find($id);

        if (!$booking) {
            return $this->errorResponse('Booking not found.', 404);
        }

        if (!$booking->business->isOwnerOrMember($user) && !$user->isAdmin()) {
            return $this->errorResponse('Unauthorized to manage this booking.', 403);
        }

        if (!$booking->canBeCompleted()) {
            return $this->errorResponse("Only confirmed or in-progress bookings can be marked as completed. Current: '{$booking->status}'.", 422);
        }

        $paymentStatus = $request->input('payment_status', Booking::PAYMENT_PAID);
        $booking->update([
            'payment_status' => $paymentStatus,
            'paid_amount' => $paymentStatus === Booking::PAYMENT_PAID ? $booking->total_price : $booking->paid_amount,
            'remaining_balance' => $paymentStatus === Booking::PAYMENT_PAID ? 0.00 : $booking->remaining_balance,
        ]);

        $booking->transitionToStatus(Booking::STATUS_COMPLETED, $user->id, 'Completed by host');
        $booking->transitionOperationalStatus(Booking::OP_COMPLETED, $user->id, 'Service concluded');

        // Notify Traveler to leave review
        Notification::createNotification([
            'user_id' => $booking->user_id,
            'type' => 'booking_completed',
            'category' => 'Booking',
            'title' => 'Booking Completed',
            'description' => "Your visit to {$booking->business->name} has concluded. Please leave a review to share your experience!",
            'link' => "/businesses/{$booking->business_id}",
            'data' => [
                'booking_id' => $booking->id,
                'business_id' => $booking->business_id,
            ],
        ]);

        $booking->load(['business.province', 'service', 'user', 'items', 'assignments.assignedUser', 'payments']);

        return $this->successResponse(new BookingResource($booking), 'Booking marked as completed.');
    }

    /**
     * Assign staff member, guide, or driver to a booking.
     */
    public function assign(Request $request, int|string $id): JsonResponse
    {
        $user = $request->user();
        $booking = Booking::with('business')->find($id);

        if (!$booking) {
            return $this->errorResponse('Booking not found.', 404);
        }

        if (!$booking->business->isOwnerOrMember($user) && !$user->isAdmin()) {
            return $this->errorResponse('Unauthorized to assign staff for this business.', 403);
        }

        $staffId = $request->input('assigned_user_id') ?? $request->input('staff_id');
        if (!$staffId) {
            return $this->errorResponse('assigned_user_id is required.', 422);
        }

        $staffUser = User::find($staffId);
        if (!$staffUser) {
            return $this->errorResponse('Staff user not found.', 404);
        }

        $role = $request->input('role', 'staff');
        $notes = $request->input('notes');

        try {
            $assignment = $this->assignmentService->assignStaff($booking, $staffUser, $user, $role, $notes);

            $booking->load(['assignments.assignedUser', 'business', 'service', 'items']);

            return $this->successResponse([
                'assignment' => $assignment,
                'booking' => new BookingResource($booking),
            ], "Successfully assigned {$staffUser->name} as {$role} to this booking.");
        } catch (\Exception $e) {
            return $this->errorResponse('Failed to assign staff: ' . $e->getMessage(), 500);
        }
    }

    /**
     * Update operational fulfillment status.
     */
    public function updateOperationalStatus(Request $request, int|string $id): JsonResponse
    {
        $user = $request->user();
        $booking = Booking::with('business')->find($id);

        if (!$booking) {
            return $this->errorResponse('Booking not found.', 404);
        }

        if (!$booking->business->isOwnerOrMember($user) && !$user->isAdmin()) {
            return $this->errorResponse('Unauthorized.', 403);
        }

        $opStatus = $request->input('operational_status');
        $validStatuses = [
            Booking::OP_ASSIGNED,
            Booking::OP_ACCEPTED,
            Booking::OP_PREPARING,
            Booking::OP_READY,
            Booking::OP_CHECKED_IN,
            Booking::OP_IN_PROGRESS,
            Booking::OP_COMPLETED,
            Booking::OP_NO_SHOW,
        ];

        if (!in_array($opStatus, $validStatuses, true)) {
            return $this->errorResponse("Invalid operational status '{$opStatus}'.", 422);
        }

        $reason = $request->input('reason', "Operational status updated to {$opStatus}");
        $booking->transitionOperationalStatus($opStatus, $user->id, $reason);

        $booking->load(['business.province', 'service', 'user', 'items', 'assignments.assignedUser']);

        return $this->successResponse(new BookingResource($booking), "Operational status updated to '{$opStatus}'.");
    }

    /**
     * Verify customer QR code voucher on-site.
     */
    public function verifyQr(Request $request): JsonResponse
    {
        $user = $request->user();
        $token = $request->input('qr_code_token') ?? $request->input('token');

        if (!$token) {
            return $this->errorResponse('QR code token is required.', 422);
        }

        $result = $this->assignmentService->verifyQrCode($token, $user);

        if (!$result['valid']) {
            return $this->errorResponse($result['message'], 400, $result);
        }

        return $this->successResponse([
            'booking' => new BookingResource($result['booking']),
            'message' => $result['message'],
        ], $result['message']);
    }

    /**
     * Review and approve/reject tourist refund request.
     */
    public function reviewRefund(Request $request, int|string $id): JsonResponse
    {
        $user = $request->user();
        $booking = Booking::with('business')->find($id);

        if (!$booking) {
            return $this->errorResponse('Booking not found.', 404);
        }

        if (!$booking->business->isOwnerOrMember($user) && !$user->isAdmin()) {
            return $this->errorResponse('Unauthorized.', 403);
        }

        $refund = Refund::where('booking_id', $booking->id)
            ->where('status', Refund::STATUS_PENDING)
            ->latest()
            ->first();

        if (!$refund) {
            return $this->errorResponse('No pending refund request found for this booking.', 404);
        }

        $action = $request->input('action', 'approve'); // approve or reject

        try {
            if ($action === 'approve') {
                $processed = $this->refundService->approveRefund($refund, $user);
                $msg = 'Refund approved and balance adjusted.';
            } else {
                $reason = $request->input('rejection_reason', 'Declined per cancellation policy');
                $processed = $this->refundService->rejectRefund($refund, $user, $reason);
                $msg = 'Refund request rejected.';
            }

            return $this->successResponse([
                'refund' => $processed,
                'booking' => new BookingResource($booking->fresh(['business', 'payments', 'refunds', 'items'])),
            ], $msg);
        } catch (\Exception $e) {
            return $this->errorResponse('Refund action failed: ' . $e->getMessage(), 500);
        }
    }

    /**
     * Booking statistics for business owner dashboard.
     */
    public function statistics(Request $request): JsonResponse
    {
        $user = $request->user();
        $query = Booking::query();

        if (!$user->isAdmin()) {
            $query->whereHas('business', function ($q) use ($user) {
                $q->where('owner_id', $user->id)
                  ->orWhereHas('members', fn ($mq) => $mq->where('user_id', $user->id)->where('is_active', true));
            });
        }

        if ($businessId = $request->input('business_id')) {
            $query->where('business_id', $businessId);
        }

        $total = (clone $query)->count();
        $pending = (clone $query)->whereIn('status', [Booking::STATUS_PENDING, Booking::STATUS_AWAITING_PAYMENT])->count();
        $confirmed = (clone $query)->where('status', Booking::STATUS_CONFIRMED)->count();
        $completed = (clone $query)->where('status', Booking::STATUS_COMPLETED)->count();
        $cancelled = (clone $query)->where('status', Booking::STATUS_CANCELLED)->count();
        $refunded = (clone $query)->whereIn('status', [Booking::STATUS_REFUND_PENDING, Booking::STATUS_REFUNDED])->count();

        $revenue = (clone $query)->whereIn('status', [Booking::STATUS_CONFIRMED, Booking::STATUS_COMPLETED])->sum('paid_amount');
        $upcoming = (clone $query)->where('status', Booking::STATUS_CONFIRMED)
            ->whereDate('booking_date', '>=', now()->toDateString())
            ->count();

        return $this->successResponse([
            'total_bookings' => $total,
            'pending_bookings' => $pending,
            'confirmed_bookings' => $confirmed,
            'completed_bookings' => $completed,
            'cancelled_bookings' => $cancelled,
            'refunded_bookings' => $refunded,
            'upcoming_bookings' => $upcoming,
            'total_revenue' => round((float) $revenue, 2),
            'currency' => 'USD',
        ], 'Booking statistics retrieved successfully.');
    }
}
