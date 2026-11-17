<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Models\Payout;
use App\Services\PayoutService;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AdminPayoutController extends Controller
{
    use ApiResponse;

    protected PayoutService $payoutService;

    public function __construct(PayoutService $payoutService)
    {
        $this->payoutService = $payoutService;
    }

    /**
     * List all business payout settlement requests across platform.
     */
    public function index(Request $request): JsonResponse
    {
        $query = Payout::with(['business.owner', 'requester', 'approver']);

        if ($status = $request->input('status')) {
            if ($status !== 'all') {
                $query->where('status', $status);
            }
        }

        if ($businessId = $request->input('business_id')) {
            $query->where('business_id', $businessId);
        }

        $perPage = min((int) $request->input('per_page', 20), 100);
        $payouts = $query->latest()->paginate($perPage);

        return $this->successResponse([
            'payouts' => $payouts->items(),
            'pagination' => [
                'current_page' => $payouts->currentPage(),
                'last_page' => $payouts->lastPage(),
                'per_page' => $payouts->perPage(),
                'total' => $payouts->total(),
            ],
        ], 'Platform payouts retrieved.');
    }

    /**
     * Approve and disburse a business payout.
     */
    public function approve(Request $request, int|string $id): JsonResponse
    {
        $admin = $request->user();
        $payout = Payout::find($id);

        if (!$payout) {
            return $this->errorResponse('Payout request not found.', 404);
        }

        $settlementRef = $request->input('settlement_reference');

        try {
            $approved = $this->payoutService->approvePayout($payout, $admin, $settlementRef);

            return $this->successResponse([
                'payout' => $approved->fresh(['business', 'requester', 'approver']),
            ], "Payout of \${$approved->amount} approved and settled successfully.");
        } catch (\Exception $e) {
            return $this->errorResponse('Failed to approve payout: ' . $e->getMessage(), 500);
        }
    }

    /**
     * Reject a business payout request.
     */
    public function reject(Request $request, int|string $id): JsonResponse
    {
        $admin = $request->user();
        $payout = Payout::find($id);

        if (!$payout) {
            return $this->errorResponse('Payout request not found.', 404);
        }

        $reason = $request->input('rejection_reason', 'Declined by platform administrator');

        try {
            $rejected = $this->payoutService->rejectPayout($payout, $admin, $reason);

            return $this->successResponse([
                'payout' => $rejected->fresh(['business', 'requester']),
            ], 'Payout request rejected and funds restored to business balance.');
        } catch (\Exception $e) {
            return $this->errorResponse('Failed to reject payout: ' . $e->getMessage(), 500);
        }
    }
}
