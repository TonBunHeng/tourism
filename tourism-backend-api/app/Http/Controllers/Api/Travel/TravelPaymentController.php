<?php

namespace App\Http\Controllers\Api\Travel;

use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Models\Payment;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

require_once base_path('payment/config.php');
require_once base_path('payment/PaymentService.php');
require_once base_path('payment/PaymentController.php');

class TravelPaymentController extends Controller
{
    use ApiResponse;

    protected \Payment\PaymentController $paymentController;
    protected \Payment\PaymentService $paymentService;

    public function __construct()
    {
        $this->paymentController = new \Payment\PaymentController();
        $this->paymentService = new \Payment\PaymentService();
    }

    /**
     * Initiate payment for a booking using official ABA PayWay.
     */
    public function initiate(Request $request, int|string $id): JsonResponse
    {
        $user = $request->user();
        $params = array_merge($request->all(), ['booking_id' => (int) $id]);

        $res = $this->paymentController->create($params, $user?->id);

        if (!($res['success'] ?? false)) {
            return $this->errorResponse($res['message'] ?? 'Payment initiation failed.', 422, $res['errors'] ?? null);
        }

        return $this->createdResponse($res['data'] ?? [], $res['message'] ?? 'Payment initiated successfully.');
    }

    /**
     * Check payment status with ABA PayWay gateway.
     */
    public function show(Request $request, int|string $id): JsonResponse
    {
        $user = $request->user();
        $res = $this->paymentController->show($id, $user?->id);

        if (!($res['success'] ?? false)) {
            return $this->errorResponse($res['message'] ?? 'Payment not found.', 404);
        }

        return $this->successResponse($res['data'] ?? [], $res['message'] ?? 'Payment status retrieved.');
    }

    /**
     * Verify payment status and settle with ABA PayWay gateway.
     */
    public function verify(Request $request, int|string $id): JsonResponse
    {
        $user = $request->user();
        // Authenticated owner only (status() enforces ownership); simulation still requires
        // PAYMENT_ALLOW_SIMULATION=true in a non-production environment.
        $res = $this->paymentController->status($id, $user?->id, $request->all(), true);

        if (!($res['success'] ?? false)) {
            return $this->errorResponse($res['message'] ?? 'Payment verification failed.', 400);
        }

        return $this->successResponse($res['data'] ?? [], $res['message'] ?? 'Payment confirmed successfully.');
    }

    /**
     * Webhook listener for ABA PayWay callback.
     */
    public function webhook(Request $request): JsonResponse
    {
        $payload = $request->all();
        $reference = $payload['tran_id']
            ?? $payload['payment_reference']
            ?? $payload['reference']
            ?? null;

        if (!$reference) {
            return response()->json(['success' => false, 'message' => 'Missing transaction reference.'], 400);
        }

        try {
            // Never simulated: settlement requires ABA's check-transaction confirmation.
            $result = $this->paymentService->verifyAndSettlePayment($reference, $payload);
            return response()->json([
                'success' => true,
                'message' => 'Webhook processed successfully.',
                'status'  => 0,
                'data'    => ['payment_status' => $result['payment']['status'] ?? null],
            ]);
        } catch (\Exception $e) {
            report($e);
            return response()->json(['success' => false, 'message' => 'Webhook processing failed.', 'status' => 1], 500);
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

