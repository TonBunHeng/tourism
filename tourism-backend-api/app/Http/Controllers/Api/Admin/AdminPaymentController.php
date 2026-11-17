<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Models\Business;
use App\Models\CommissionTransaction;
use App\Models\Payment;
use App\Models\Payout;
use App\Models\Refund;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AdminPaymentController extends Controller
{
    use ApiResponse;

    /**
     * List all platform payments with extensive filtering.
     */
    public function index(Request $request): JsonResponse
    {
        $query = Payment::with(['booking.business', 'booking.user', 'transactions']);

        if ($status = $request->input('status')) {
            if ($status !== 'all') {
                $query->where('status', $status);
            }
        }

        if ($method = $request->input('payment_method')) {
            $query->where('payment_method', $method);
        }

        if ($businessId = $request->input('business_id')) {
            $query->where('business_id', $businessId);
        }

        if ($search = $request->input('search')) {
            $query->where(function ($q) use ($search) {
                $q->where('payment_reference', 'like', "%{$search}%")
                  ->orWhere('provider_tx_id', 'like', "%{$search}%")
                  ->orWhereHas('booking', fn ($bq) => $bq->where('booking_reference', 'like', "%{$search}%"));
            });
        }

        $perPage = min((int) $request->input('per_page', 20), 100);
        $payments = $query->latest()->paginate($perPage);

        return $this->successResponse([
            'payments' => $payments->items(),
            'pagination' => [
                'current_page' => $payments->currentPage(),
                'last_page' => $payments->lastPage(),
                'per_page' => $payments->perPage(),
                'total' => $payments->total(),
            ],
        ], 'Platform payments retrieved successfully.');
    }

    /**
     * Platform financial overview & revenue analytics.
     */
    public function financialOverview(): JsonResponse
    {
        $grossBookingVolume = (float) Payment::where('status', Payment::STATUS_PAID)->sum('amount');
        $platformCommissions = (float) CommissionTransaction::where('status', 'settled')->sum('commission_amount');
        $netBusinessEarnings = (float) CommissionTransaction::where('status', 'settled')->sum('business_net_amount');
        $disbursedPayouts = (float) Payout::where('status', Payout::STATUS_COMPLETED)->sum('amount');
        $pendingPayouts = (float) Payout::where('status', Payout::STATUS_PENDING)->sum('amount');
        $refundedTotal = (float) Refund::where('status', Refund::STATUS_PROCESSED)->sum('net_refund_amount');

        return $this->successResponse([
            'gross_booking_volume' => round($grossBookingVolume, 2),
            'platform_commissions' => round($platformCommissions, 2),
            'net_business_earnings' => round($netBusinessEarnings, 2),
            'disbursed_payouts' => round($disbursedPayouts, 2),
            'pending_payouts' => round($pendingPayouts, 2),
            'refunded_total' => round($refundedTotal, 2),
            'currency' => 'USD',
        ], 'Platform financial overview retrieved.');
    }
}
