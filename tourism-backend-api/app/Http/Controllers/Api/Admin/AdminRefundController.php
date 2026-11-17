<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Models\Refund;
use App\Services\RefundService;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AdminRefundController extends Controller
{
    use ApiResponse;

    protected RefundService $refundService;

    public function __construct(RefundService $refundService)
    {
        $this->refundService = $refundService;
    }

    /**
     * List all platform refunds and cancellation claims.
     */
    public function index(Request $request): JsonResponse
    {
        $query = Refund::with(['booking.business', 'booking.user', 'requester', 'reviewer']);

        if ($status = $request->input('status')) {
            if ($status !== 'all') {
                $query->where('status', $status);
            }
        }

        $perPage = min((int) $request->input('per_page', 20), 100);
        $refunds = $query->latest()->paginate($perPage);

        return $this->successResponse([
            'refunds' => $refunds->items(),
            'pagination' => [
                'current_page' => $refunds->currentPage(),
                'last_page' => $refunds->lastPage(),
                'per_page' => $refunds->perPage(),
                'total' => $refunds->total(),
            ],
        ], 'Platform refunds retrieved.');
    }

    /**
     * Admin approve a refund request.
     */
    public function approve(Request $request, int|string $id): JsonResponse
    {
        $admin = $request->user();
        $refund = Refund::find($id);

        if (!$refund) {
            return $this->errorResponse('Refund request not found.', 404);
        }

        try {
            $processed = $this->refundService->approveRefund($refund, $admin);

            return $this->successResponse([
                'refund' => $processed->fresh(['booking', 'requester', 'reviewer']),
            ], "Refund of \${$processed->net_refund_amount} approved and settled.");
        } catch (\Exception $e) {
            return $this->errorResponse('Failed to approve refund: ' . $e->getMessage(), 500);
        }
    }

    /**
     * Admin reject a refund request.
     */
    public function reject(Request $request, int|string $id): JsonResponse
    {
        $admin = $request->user();
        $refund = Refund::find($id);

        if (!$refund) {
            return $this->errorResponse('Refund request not found.', 404);
        }

        $reason = $request->input('rejection_reason', 'Declined by administrator');

        try {
            $rejected = $this->refundService->rejectRefund($refund, $admin, $reason);

            return $this->successResponse([
                'refund' => $rejected->fresh(['booking', 'requester']),
            ], 'Refund request rejected.');
        } catch (\Exception $e) {
            return $this->errorResponse('Failed to reject refund: ' . $e->getMessage(), 500);
        }
    }
}
