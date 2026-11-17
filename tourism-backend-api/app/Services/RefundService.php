<?php

namespace App\Services;

use App\Models\Booking;
use App\Models\BusinessBalance;
use App\Models\CommissionTransaction;
use App\Models\Notification;
use App\Models\Payment;
use App\Models\PaymentTransaction;
use App\Models\Refund;
use App\Models\User;
use App\Services\AuditLogger;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

class RefundService
{
    /**
     * Calculate refundable amount and cancellation fee based on booking policy and hours remaining.
     */
    public function calculateRefund(Booking $booking): array
    {
        $paid = (float) $booking->paid_amount;
        if ($paid <= 0) {
            return [
                'paid_amount' => 0.00,
                'refundable_amount' => 0.00,
                'cancellation_fee' => 0.00,
                'refund_percentage' => 0,
                'policy_note' => 'No payment has been collected for this booking.',
            ];
        }

        $bookingDate = Carbon::parse($booking->booking_date);
        $hoursRemaining = now()->diffInHours($bookingDate, false);

        $policy = $booking->cancellation_policy ?? 'flexible';

        if ($hoursRemaining >= 48) {
            $percentage = 100;
            $feePercentage = 0;
            $note = 'Full 100% refund eligible (requested more than 48 hours before date).';
        } elseif ($hoursRemaining >= 24) {
            $percentage = 50;
            $feePercentage = 50;
            $note = '50% partial refund eligible with 50% late cancellation fee (requested between 24 and 48 hours before date).';
        } else {
            $percentage = 0;
            $feePercentage = 100;
            $note = 'Non-refundable (requested less than 24 hours before reservation time).';
        }

        $refundable = round(($paid * $percentage) / 100, 2);
        $fee = round(($paid * $feePercentage) / 100, 2);

        return [
            'paid_amount' => $paid,
            'refundable_amount' => $refundable,
            'cancellation_fee' => $fee,
            'refund_percentage' => $percentage,
            'policy_note' => $note,
        ];
    }

    /**
     * Submit a refund request.
     */
    public function requestRefund(Booking $booking, User $requester, string $reason): Refund
    {
        return DB::transaction(function () use ($booking, $requester, $reason) {
            $calc = $this->calculateRefund($booking);
            $payment = $booking->payments()->where('status', Payment::STATUS_PAID)->latest()->first();

            $refund = Refund::create([
                'booking_id' => $booking->id,
                'payment_id' => $payment?->id,
                'requested_by' => $requester->id,
                'amount' => $calc['paid_amount'],
                'cancellation_fee' => $calc['cancellation_fee'],
                'net_refund_amount' => $calc['refundable_amount'],
                'currency' => $booking->currency ?: 'USD',
                'reason' => $reason,
                'status' => Refund::STATUS_PENDING,
            ]);

            $booking->transitionToStatus(
                Booking::STATUS_REFUND_PENDING,
                $requester->id,
                "Refund request submitted: {$reason}"
            );

            // Notify Business Owner
            if ($booking->business && $booking->business->owner_id) {
                Notification::createNotification([
                    'user_id' => $booking->business->owner_id,
                    'type' => 'refund_requested',
                    'category' => 'Refund',
                    'title' => 'Refund Requested',
                    'description' => "Customer {$booking->customer_name} requested a refund for booking #{$booking->booking_reference}.",
                    'link' => "/business/bookings",
                    'data' => [
                        'refund_id' => $refund->id,
                        'booking_id' => $booking->id,
                        'amount' => $refund->net_refund_amount,
                    ],
                ]);
            }

            AuditLogger::log(
                action: 'refund_requested',
                entityType: 'Refund',
                entityId: $refund->id,
                description: "User {$requester->name} requested refund of \${$refund->net_refund_amount} for booking {$booking->booking_reference}.",
                userId: $requester->id
            );

            return $refund;
        });
    }

    /**
     * Approve and settle a refund.
     */
    public function approveRefund(Refund $refund, User $reviewer): Refund
    {
        return DB::transaction(function () use ($refund, $reviewer) {
            $lockedRefund = Refund::where('id', $refund->id)->lockForUpdate()->first();
            if ($lockedRefund->status !== Refund::STATUS_PENDING) {
                return $lockedRefund;
            }

            $booking = Booking::where('id', $lockedRefund->booking_id)->lockForUpdate()->first();
            $payment = $lockedRefund->payment_id ? Payment::find($lockedRefund->payment_id) : null;

            $lockedRefund->update([
                'status' => Refund::STATUS_PROCESSED,
                'reviewed_by' => $reviewer->id,
                'reviewed_at' => now(),
                'processed_at' => now(),
            ]);

            if ($payment) {
                $payment->update([
                    'status' => $lockedRefund->cancellation_fee > 0 ? Payment::STATUS_PARTIALLY_REFUNDED : Payment::STATUS_REFUNDED,
                ]);

                PaymentTransaction::create([
                    'payment_id' => $payment->id,
                    'transaction_type' => 'refund',
                    'amount' => $lockedRefund->net_refund_amount,
                    'currency' => $payment->currency,
                    'status' => 'success',
                    'provider_reference' => 'REF-' . strtoupper(\Illuminate\Support\Str::random(10)),
                    'raw_payload' => ['refund_id' => $lockedRefund->id, 'approved_by' => $reviewer->id],
                ]);
            }

            // Adjust business balance
            $balance = BusinessBalance::getOrCreate($booking->business_id);
            $deduction = $lockedRefund->net_refund_amount;
            $balance->available_balance = max(0.00, $balance->available_balance - $deduction);
            $balance->save();

            // Update booking status
            $booking->transitionToStatus(
                Booking::STATUS_REFUNDED,
                $reviewer->id,
                "Refund approved by {$reviewer->name}: \${$lockedRefund->net_refund_amount} disbursed"
            );
            $booking->update([
                'payment_status' => Booking::PAYMENT_REFUNDED,
                'refundable_amount' => $lockedRefund->net_refund_amount,
                'cancellation_fee' => $lockedRefund->cancellation_fee,
            ]);

            // Notify traveler
            Notification::createNotification([
                'user_id' => $booking->user_id,
                'type' => 'refund_processed',
                'category' => 'Refund',
                'title' => 'Refund Approved & Processed',
                'description' => "Your refund of \${$lockedRefund->net_refund_amount} for booking #{$booking->booking_reference} has been processed.",
                'link' => "/bookings",
                'data' => [
                    'refund_id' => $lockedRefund->id,
                    'amount' => $lockedRefund->net_refund_amount,
                ],
            ]);

            AuditLogger::log(
                action: 'refund_approved',
                entityType: 'Refund',
                entityId: $lockedRefund->id,
                description: "Refund of \${$lockedRefund->net_refund_amount} approved by {$reviewer->name}.",
                userId: $reviewer->id
            );

            return $lockedRefund;
        });
    }

    /**
     * Reject a refund request.
     */
    public function rejectRefund(Refund $refund, User $reviewer, string $reason): Refund
    {
        return DB::transaction(function () use ($refund, $reviewer, $reason) {
            $lockedRefund = Refund::where('id', $refund->id)->lockForUpdate()->first();
            $booking = Booking::find($lockedRefund->booking_id);

            $lockedRefund->update([
                'status' => Refund::STATUS_REJECTED,
                'reviewed_by' => $reviewer->id,
                'rejection_reason' => $reason,
                'reviewed_at' => now(),
            ]);

            if ($booking) {
                // Revert booking status to confirmed if it was confirmed prior
                $booking->transitionToStatus(
                    Booking::STATUS_CONFIRMED,
                    $reviewer->id,
                    "Refund request rejected: {$reason}"
                );
            }

            // Notify traveler
            if ($booking) {
                Notification::createNotification([
                    'user_id' => $booking->user_id,
                    'type' => 'refund_rejected',
                    'category' => 'Refund',
                    'title' => 'Refund Request Declined',
                    'description' => "Your refund request for booking #{$booking->booking_reference} was declined: {$reason}",
                    'link' => "/bookings",
                    'data' => [
                        'refund_id' => $lockedRefund->id,
                        'reason' => $reason,
                    ],
                ]);
            }

            return $lockedRefund;
        });
    }
}
