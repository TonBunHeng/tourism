<?php

namespace App\Http\Controllers\Api\Business;

use App\Http\Controllers\Controller;
use App\Models\Business;
use App\Models\BusinessBalance;
use App\Models\CommissionTransaction;
use App\Models\Payment;
use App\Models\Payout;
use App\Services\PayoutService;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class BusinessFinanceController extends Controller
{
    use ApiResponse;

    protected PayoutService $payoutService;

    public function __construct(PayoutService $payoutService)
    {
        $this->payoutService = $payoutService;
    }

    /**
     * Financial summary and balance overview for business owner.
     */
    public function overview(Request $request): JsonResponse
    {
        $user = $request->user();
        $businessId = $request->input('business_id');

        $business = null;
        if ($businessId) {
            $business = Business::find($businessId);
        } else {
            $business = Business::where('owner_id', $user->id)->first();
        }

        if (!$business && !$user->isAdmin()) {
            return $this->errorResponse('No business found for this account.', 404);
        }

        $bizId = $business ? $business->id : null;

        $balance = $bizId ? BusinessBalance::getOrCreate($bizId) : null;

        $paymentsQuery = Payment::where('status', Payment::STATUS_PAID);
        $commissionsQuery = CommissionTransaction::query();
        $payoutsQuery = Payout::query();

        if ($bizId) {
            $paymentsQuery->where('business_id', $bizId);
            $commissionsQuery->where('business_id', $bizId);
            $payoutsQuery->where('business_id', $bizId);
        }

        $grossRevenue = (float) $paymentsQuery->sum('amount');
        $commissionTotal = (float) $commissionsQuery->sum('commission_amount');
        $netEarnings = (float) $commissionsQuery->sum('business_net_amount');
        $payoutsTotal = (float) (clone $payoutsQuery)->where('status', Payout::STATUS_COMPLETED)->sum('amount');
        $pendingPayouts = (float) (clone $payoutsQuery)->where('status', Payout::STATUS_PENDING)->sum('amount');

        $recentTransactions = $commissionsQuery->with(['booking', 'payment'])
            ->latest()
            ->limit(10)
            ->get();

        $recentPayouts = $payoutsQuery->latest()->limit(10)->get();

        return $this->successResponse([
            'balance' => [
                'available_balance' => (float) ($balance?->available_balance ?? max(0, $netEarnings - $payoutsTotal - $pendingPayouts)),
                'pending_balance' => (float) ($balance?->pending_balance ?? $pendingPayouts),
                'total_earnings' => (float) ($balance?->total_earnings ?? $netEarnings),
                'total_commission_paid' => (float) ($balance?->total_commission_paid ?? $commissionTotal),
                'total_withdrawn' => (float) ($balance?->total_withdrawn ?? $payoutsTotal),
                'currency' => $balance?->currency ?? 'USD',
            ],
            'gross_revenue' => $grossRevenue,
            'recent_commissions' => $recentTransactions,
            'recent_payouts' => $recentPayouts,
        ], 'Business financial overview retrieved.');
    }

    /**
     * Request a business payout settlement.
     */
    public function requestPayout(Request $request): JsonResponse
    {
        $user = $request->user();
        $businessId = $request->input('business_id');

        $business = Business::find($businessId);
        if (!$business) {
            $business = Business::where('owner_id', $user->id)->first();
        }

        if (!$business) {
            return $this->errorResponse('Business not found.', 404);
        }

        if ($business->owner_id !== $user->id && !$user->isAdmin()) {
            return $this->errorResponse('Unauthorized to request payouts for this business.', 403);
        }

        $request->validate([
            'amount' => 'required|numeric|min:5',
            'account_name' => 'required|string|max:150',
            'account_number' => 'required|string|max:100',
            'payout_method' => 'nullable|string',
            'bank_name' => 'nullable|string',
        ]);

        try {
            $payout = $this->payoutService->requestPayout($business, $user, $request->all());

            return $this->createdResponse([
                'payout' => $payout,
                'balance' => BusinessBalance::getOrCreate($business->id),
            ], "Payout request of \${$payout->amount} submitted successfully.");
        } catch (\InvalidArgumentException $e) {
            return $this->errorResponse($e->getMessage(), 422);
        } catch (\Exception $e) {
            return $this->errorResponse('Payout request failed: ' . $e->getMessage(), 500);
        }
    }

    /**
     * List business payouts.
     */
    public function payouts(Request $request): JsonResponse
    {
        $user = $request->user();
        $businessId = $request->input('business_id');

        $query = Payout::with('business');

        if (!$user->isAdmin()) {
            $query->whereHas('business', function ($q) use ($user) {
                $q->where('owner_id', $user->id);
            });
        }

        if ($businessId) {
            $query->where('business_id', $businessId);
        }

        $payouts = $query->latest()->paginate(15);

        return $this->successResponse([
            'payouts' => $payouts->items(),
            'pagination' => [
                'current_page' => $payouts->currentPage(),
                'last_page' => $payouts->lastPage(),
                'total' => $payouts->total(),
            ],
        ], 'Payout history retrieved.');
    }
}
