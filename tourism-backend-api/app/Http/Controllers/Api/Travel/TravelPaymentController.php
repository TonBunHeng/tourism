<?php

namespace App\Http\Controllers\Api\Travel;

use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Models\Payment;
use App\Services\PaymentEngineService;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class TravelPaymentController extends Controller
{
    use ApiResponse;

    protected PaymentEngineService $paymentEngine;

    public function __construct(PaymentEngineService $paymentEngine)
    {
        $this->paymentEngine = $paymentEngine;
    }

    /**
     * Initiate payment for a booking.
     */
    public function initiate(Request $request, int|string $id): JsonResponse
    {
        $user = $request->user();
        $booking = Booking::with('business')->find($id);

        if (!$booking) {
            return $this->errorResponse('Booking not found.', 404);
        }

        if ($user && $booking->user_id !== $user->id && !$user->isAdmin()) {
            return $this->errorResponse('Unauthorized to make payment for this booking.', 403);
        }

        if ($booking->remaining_balance <= 0 && $booking->isPaid()) {
            return $this->errorResponse('This booking is already fully paid.', 422);
        }

        try {
            $result = $this->paymentEngine->initiatePayment($booking, $request->all());

            return $this->createdResponse([
                'payment' => [
                    'id' => $result['payment']->id,
                    'payment_reference' => $result['payment']->payment_reference,
                    'amount' => (float) $result['payment']->amount,
                    'currency' => $result['payment']->currency,
                    'payment_method' => $result['payment']->payment_method,
                    'status' => $result['payment']->status,
                    'expires_at' => $result['payment']->expired_at?->toIso8601String(),
                ],
                'gateway' => $result['gateway_data'],
            ], 'Payment initiated successfully.');
        } catch (\InvalidArgumentException $e) {
            return $this->errorResponse($e->getMessage(), 422);
        } catch (\Exception $e) {
            return $this->errorResponse('Payment initiation failed: ' . $e->getMessage(), 500);
        }
    }

    /**
     * Check payment status.
     */
    public function show(Request $request, int|string $id): JsonResponse
    {
        $user = $request->user();
        $payment = Payment::with(['booking', 'transactions'])->find($id);

        if (!$payment) {
            return $this->errorResponse('Payment not found.', 404);
        }

        if ($user && $payment->user_id !== $user->id && !$user->isAdmin()) {
            return $this->errorResponse('Unauthorized to view this payment.', 403);
        }

        return $this->successResponse([
            'payment' => [
                'id' => $payment->id,
                'payment_reference' => $payment->payment_reference,
                'booking_id' => $payment->booking_id,
                'booking_reference' => $payment->booking?->booking_reference,
                'amount' => (float) $payment->amount,
                'currency' => $payment->currency,
                'payment_method' => $payment->payment_method,
                'status' => $payment->status,
                'paid_at' => $payment->paid_at?->toIso8601String(),
                'gateway' => $payment->provider_response,
            ],
            'booking_status' => $payment->booking?->status,
            'is_paid' => $payment->isPaid(),
        ], 'Payment status retrieved.');
    }

    /**
     * Verify payment status and settle (polling or immediate check).
     */
    public function verify(Request $request, int|string $id): JsonResponse
    {
        $payment = Payment::with('booking')->find($id);

        if (!$payment) {
            return $this->errorResponse('Payment not found.', 404);
        }

        try {
            $settled = $this->paymentEngine->verifyAndSettlePayment($payment, $request->all());

            return $this->successResponse([
                'payment' => [
                    'id' => $settled->id,
                    'payment_reference' => $settled->payment_reference,
                    'status' => $settled->status,
                    'paid_at' => $settled->paid_at?->toIso8601String(),
                ],
                'booking' => [
                    'id' => $settled->booking?->id,
                    'booking_reference' => $settled->booking?->booking_reference,
                    'status' => $settled->booking?->status,
                    'payment_status' => $settled->booking?->payment_status,
                ],
                'message' => 'Payment successfully verified and settled.',
            ], 'Payment confirmed successfully.');
        } catch (\Exception $e) {
            return $this->errorResponse('Payment verification failed: ' . $e->getMessage(), 500);
        }
    }

    /**
     * Webhook listener for payment providers (Bakong, ABA PayWay, etc.).
     */
    public function webhook(Request $request): JsonResponse
    {
        $payload = $request->all();
        $reference = $payload['payment_reference'] ?? $payload['reference'] ?? $payload['tran_id'] ?? null;

        if (!$reference) {
            return response()->json(['success' => false, 'message' => 'Missing transaction reference.'], 400);
        }

        $payment = Payment::where('payment_reference', $reference)
            ->orWhere('id', $payload['payment_id'] ?? 0)
            ->first();

        if (!$payment) {
            return response()->json(['success' => false, 'message' => 'Payment transaction not found.'], 404);
        }

        try {
            $this->paymentEngine->verifyAndSettlePayment($payment, $payload);
            return response()->json(['success' => true, 'message' => 'Webhook processed successfully.']);
        } catch (\Exception $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 500);
        }
    }

    /**
     * List user's payments & receipts.
     */
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();

        $payments = Payment::with(['booking.business'])
            ->where('user_id', $user->id)
            ->latest()
            ->paginate(15);

        return $this->successResponse([
            'payments' => $payments->items(),
            'pagination' => [
                'current_page' => $payments->currentPage(),
                'last_page' => $payments->lastPage(),
                'total' => $payments->total(),
            ],
        ], 'Payment history retrieved.');
    }
}
