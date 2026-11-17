<?php

namespace App\Services;

use App\Models\Business;
use App\Models\BusinessBalance;
use App\Models\Notification;
use App\Models\Payout;
use App\Models\User;
use App\Services\AuditLogger;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

class PayoutService
{
    /**
     * Request a new payout for a business.
     */
    public function requestPayout(Business $business, User $requestedBy, array $data): Payout
    {
        return DB::transaction(function () use ($business, $requestedBy, $data) {
            $amount = (float) $data['amount'];
            if ($amount <= 0) {
                throw new InvalidArgumentException('Payout amount must be greater than zero.');
            }

            $balance = BusinessBalance::getOrCreate($business->id);
            if ($balance->available_balance < $amount) {
                throw new InvalidArgumentException("Insufficient available balance (\${$balance->available_balance}) for requested payout of \${$amount}.");
            }

            // Deduct available and place into pending
            $balance->available_balance -= $amount;
            $balance->pending_balance += $amount;
            $balance->save();

            $payout = Payout::create([
                'business_id' => $business->id,
                'requested_by' => $requestedBy->id,
                'amount' => $amount,
                'currency' => $data['currency'] ?? 'USD',
                'payout_method' => $data['payout_method'] ?? 'bakong',
                'account_name' => $data['account_name'],
                'account_number' => $data['account_number'],
                'bank_name' => $data['bank_name'] ?? 'ABA Bank / Bakong',
                'status' => Payout::STATUS_PENDING,
                'notes' => $data['notes'] ?? null,
            ]);

            // Notify Admin / Super Admin
            $superAdmins = User::where('role', 'super_admin')->get();
            foreach ($superAdmins as $admin) {
                Notification::createNotification([
                    'user_id' => $admin->id,
                    'type' => 'payout_requested',
                    'category' => 'Payout',
                    'title' => 'New Payout Request',
                    'description' => "Business {$business->name} requested payout of \${$amount} ({$payout->payout_reference}).",
                    'link' => "/admin/payouts",
                    'data' => [
                        'payout_id' => $payout->id,
                        'business_id' => $business->id,
                        'amount' => $amount,
                    ],
                ]);
            }

            AuditLogger::log(
                action: 'payout_requested',
                entityType: 'Payout',
                entityId: $payout->id,
                description: "Business {$business->name} requested payout of \${$amount}.",
                newValues: $payout->toArray(),
                userId: $requestedBy->id
            );

            return $payout;
        });
    }

    /**
     * Approve and disburse payout (Admin / Super Admin).
     */
    public function approvePayout(Payout $payout, User $approver, ?string $settlementRef = null): Payout
    {
        return DB::transaction(function () use ($payout, $approver, $settlementRef) {
            $locked = Payout::where('id', $payout->id)->lockForUpdate()->first();
            if ($locked->status !== Payout::STATUS_PENDING) {
                return $locked;
            }

            $balance = BusinessBalance::getOrCreate($locked->business_id);
            $balance->pending_balance = max(0.00, $balance->pending_balance - $locked->amount);
            $balance->total_withdrawn += $locked->amount;
            $balance->save();

            $settleCode = $settlementRef ?: 'ST-' . strtoupper(\Illuminate\Support\Str::random(10));

            $locked->update([
                'status' => Payout::STATUS_COMPLETED,
                'approved_by' => $approver->id,
                'settlement_reference' => $settleCode,
                'approved_at' => now(),
                'processed_at' => now(),
            ]);

            // Notify Business Owner
            $business = Business::find($locked->business_id);
            if ($business && $business->owner_id) {
                Notification::createNotification([
                    'user_id' => $business->owner_id,
                    'type' => 'payout_settled',
                    'category' => 'Payout',
                    'title' => 'Payout Settled & Transferred',
                    'description' => "Your payout of \${$locked->amount} ({$locked->payout_reference}) has been disbursed. Settlement Ref: {$settleCode}.",
                    'link' => "/business/reports",
                    'data' => [
                        'payout_id' => $locked->id,
                        'amount' => $locked->amount,
                        'settlement_reference' => $settleCode,
                    ],
                ]);
            }

            AuditLogger::log(
                action: 'payout_approved',
                entityType: 'Payout',
                entityId: $locked->id,
                description: "Approved payout of \${$locked->amount} for {$business?->name} by {$approver->name}.",
                userId: $approver->id
            );

            return $locked;
        });
    }

    /**
     * Reject payout request and refund amount to business available balance.
     */
    public function rejectPayout(Payout $payout, User $approver, string $reason): Payout
    {
        return DB::transaction(function () use ($payout, $approver, $reason) {
            $locked = Payout::where('id', $payout->id)->lockForUpdate()->first();
            if ($locked->status !== Payout::STATUS_PENDING) {
                return $locked;
            }

            $balance = BusinessBalance::getOrCreate($locked->business_id);
            $balance->pending_balance = max(0.00, $balance->pending_balance - $locked->amount);
            $balance->available_balance += $locked->amount;
            $balance->save();

            $locked->update([
                'status' => Payout::STATUS_REJECTED,
                'approved_by' => $approver->id,
                'rejection_reason' => $reason,
                'approved_at' => now(),
            ]);

            $business = Business::find($locked->business_id);
            if ($business && $business->owner_id) {
                Notification::createNotification([
                    'user_id' => $business->owner_id,
                    'type' => 'payout_rejected',
                    'category' => 'Payout',
                    'title' => 'Payout Request Declined',
                    'description' => "Payout request for \${$locked->amount} was declined: {$reason}. Funds returned to your available balance.",
                    'link' => "/business/reports",
                    'data' => [
                        'payout_id' => $locked->id,
                        'reason' => $reason,
                    ],
                ]);
            }

            return $locked;
        });
    }
}
