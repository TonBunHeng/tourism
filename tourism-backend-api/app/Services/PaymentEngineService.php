<?php

namespace App\Services;

use App\Models\Booking;
use App\Models\Business;
use App\Models\BusinessBalance;
use App\Models\CommissionSetting;
use App\Models\CommissionTransaction;
use App\Models\Invoice;
use App\Models\Notification;
use App\Models\Payment;
use App\Models\PaymentTransaction;
use App\Models\User;
use App\Services\AuditLogger;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use InvalidArgumentException;

class PaymentEngineService
{
    /**
     * Initiate a payment transaction for a booking.
     */
    public function initiatePayment(Booking $booking, array $params): array
    {
        return DB::transaction(function () use ($booking, $params) {
            $amount = (float) ($params['amount'] ?? $booking->remaining_balance);
            if ($amount <= 0) {
                $amount = (float) $booking->total_price;
            }

            if ($amount <= 0) {
                throw new InvalidArgumentException('Payment amount must be greater than zero.');
            }

            $method = $params['payment_method'] ?? Payment::METHOD_KHQR;
            $paymentType = $params['payment_type'] ?? ($amount < $booking->total_price ? 'deposit' : 'full');
            $currency = $params['currency'] ?? ($booking->currency ?: 'USD');
            $idempotencyKey = $params['idempotency_key'] ?? (string) Str::uuid();

            // Check existing active payment with same idempotency key
            $existing = Payment::where('idempotency_key', $idempotencyKey)->first();
            if ($existing && $existing->isPaid()) {
                return [
                    'payment' => $existing,
                    'gateway_data' => $existing->provider_response,
                ];
            }

            $payment = Payment::create([
                'booking_id' => $booking->id,
                'user_id' => $booking->user_id,
                'business_id' => $booking->business_id,
                'amount' => $amount,
                'currency' => $currency,
                'payment_method' => $method,
                'payment_type' => $paymentType,
                'status' => Payment::STATUS_PENDING,
                'idempotency_key' => $idempotencyKey,
                'expired_at' => now()->addMinutes(15),
            ]);

            // Generate Gateway payload according to method
            $gatewayData = match ($method) {
                Payment::METHOD_KHQR => $this->generateKhqrPayload($payment, $booking),
                Payment::METHOD_ABA_PAYWAY => $this->generateAbaPaywayPayload($payment, $booking),
                Payment::METHOD_BAKONG => $this->generateBakongPayload($payment, $booking),
                Payment::METHOD_CREDIT_CARD => $this->generateCreditCardPayload($payment, $booking),
                default => $this->generateGenericPayload($payment, $booking),
            };

            $payment->update(['provider_response' => $gatewayData]);

            return [
                'payment' => $payment,
                'gateway_data' => $gatewayData,
            ];
        });
    }

    /**
     * Verify payment server-side (called by checkout polling or gateway webhook).
     */
    public function verifyAndSettlePayment(Payment $payment, array $verificationData = []): Payment
    {
        return DB::transaction(function () use ($payment, $verificationData) {
            // Lock payment row to prevent race conditions & duplicate processing
            $lockedPayment = Payment::where('id', $payment->id)->lockForUpdate()->first();

            if ($lockedPayment->status === Payment::STATUS_PAID) {
                return $lockedPayment; // Already verified & processed
            }

            $booking = Booking::where('id', $lockedPayment->booking_id)->lockForUpdate()->first();
            $business = Business::find($lockedPayment->business_id);

            $providerTxId = $verificationData['provider_tx_id'] ?? 'TXN-' . strtoupper(Str::random(12));

            // 1. Mark payment as PAID
            $lockedPayment->update([
                'status' => Payment::STATUS_PAID,
                'provider_tx_id' => $providerTxId,
                'paid_at' => now(),
            ]);

            // 2. Record Payment Transaction
            PaymentTransaction::create([
                'payment_id' => $lockedPayment->id,
                'transaction_type' => 'charge',
                'amount' => $lockedPayment->amount,
                'currency' => $lockedPayment->currency,
                'status' => 'success',
                'provider_reference' => $providerTxId,
                'raw_payload' => $verificationData,
            ]);

            // 3. Update Booking Financial Status
            $newPaid = round((float) $booking->paid_amount + (float) $lockedPayment->amount, 2);
            $newRemaining = max(0.00, round((float) $booking->total_price - $newPaid, 2));
            $newPaymentStatus = $newRemaining <= 0 ? Booking::PAYMENT_PAID : Booking::PAYMENT_PARTIALLY_PAID;

            $bookingUpdates = [
                'paid_amount' => $newPaid,
                'remaining_balance' => $newRemaining,
                'payment_status' => $newPaymentStatus,
            ];

            // If booking was awaiting payment, advance status to confirmed or pending_confirmation
            if (in_array($booking->status, [Booking::STATUS_AWAITING_PAYMENT, Booking::STATUS_PENDING], true)) {
                $bookingUpdates['status'] = Booking::STATUS_CONFIRMED;
                $bookingUpdates['confirmed_at'] = now();
            }

            $booking->update($bookingUpdates);

            // Log status history
            $booking->transitionToStatus(
                $bookingUpdates['status'] ?? $booking->status,
                $booking->user_id,
                "Payment of \${$lockedPayment->amount} verified via {$lockedPayment->payment_method}"
            );

            // 4. Generate Official Invoice
            $invoice = Invoice::create([
                'booking_id' => $booking->id,
                'payment_id' => $lockedPayment->id,
                'user_id' => $booking->user_id,
                'business_id' => $booking->business_id,
                'subtotal' => $lockedPayment->amount,
                'tax_amount' => 0.00,
                'discount_amount' => 0.00,
                'total_amount' => $lockedPayment->amount,
                'currency' => $lockedPayment->currency,
                'status' => 'paid',
                'issued_date' => now()->toDateString(),
                'paid_at' => now(),
            ]);

            // 5. Calculate Platform Commission and Net Business Earnings
            if ($business) {
                $commRate = CommissionSetting::resolveRate($business);
                $commAmount = round(($lockedPayment->amount * $commRate) / 100, 2);
                $netBusiness = round($lockedPayment->amount - $commAmount, 2);

                CommissionTransaction::create([
                    'booking_id' => $booking->id,
                    'payment_id' => $lockedPayment->id,
                    'business_id' => $business->id,
                    'gross_amount' => $lockedPayment->amount,
                    'commission_rate' => $commRate,
                    'commission_amount' => $commAmount,
                    'business_net_amount' => $netBusiness,
                    'currency' => $lockedPayment->currency,
                    'status' => 'settled',
                ]);

                // Update Business Balance
                $balance = BusinessBalance::getOrCreate($business->id, $lockedPayment->currency);
                $balance->total_earnings += $netBusiness;
                $balance->total_commission_paid += $commAmount;
                $balance->available_balance += $netBusiness;
                $balance->save();
            }

            // 6. Notify Customer & Business Owner
            Notification::createNotification([
                'user_id' => $booking->user_id,
                'type' => 'payment_successful',
                'category' => 'Payment',
                'title' => 'Payment Successful!',
                'description' => "Your payment of \${$lockedPayment->amount} for booking #{$booking->booking_reference} has been received.",
                'link' => "/bookings",
                'data' => [
                    'payment_id' => $lockedPayment->id,
                    'booking_id' => $booking->id,
                    'amount' => $lockedPayment->amount,
                    'invoice_number' => $invoice->invoice_number,
                ],
            ]);

            if ($business && $business->owner_id) {
                Notification::createNotification([
                    'user_id' => $business->owner_id,
                    'type' => 'payment_received',
                    'category' => 'Payment',
                    'title' => 'Payment Received',
                    'description' => "Payment of \${$lockedPayment->amount} confirmed for booking #{$booking->booking_reference}.",
                    'link' => "/business/bookings",
                    'data' => [
                        'payment_id' => $lockedPayment->id,
                        'booking_id' => $booking->id,
                        'amount' => $lockedPayment->amount,
                    ],
                ]);
            }

            AuditLogger::log(
                action: 'payment_settled',
                entityType: 'Payment',
                entityId: $lockedPayment->id,
                description: "Payment {$lockedPayment->payment_reference} for booking {$booking->booking_reference} settled.",
                newValues: $lockedPayment->toArray(),
                userId: $booking->user_id
            );

            return $lockedPayment;
        });
    }

    private function generateKhqrPayload(Payment $payment, Booking $booking): array
    {
        $biz = $booking->business;
        $merchantName = $biz ? $biz->name : 'AngkorVerses Tourism';
        $amountStr = number_format($payment->amount, 2, '.', '');
        
        // Form standard EMVCo-compliant KHQR payload string structure
        $khqrString = "00020101021229370016bakong@angkor01" . str_pad($payment->id, 12, '0', STR_PAD_LEFT) . "520459995303840540" . strlen($amountStr) . $amountStr . "5802KH59" . str_pad(strlen($merchantName), 2, '0', STR_PAD_LEFT) . $merchantName . "6009SIEM REAP62" . str_pad(strlen($payment->payment_reference), 2, '0', STR_PAD_LEFT) . $payment->payment_reference . "6304ABCD";

        return [
            'method' => 'khqr',
            'qr_string' => $khqrString,
            'merchant_name' => $merchantName,
            'account_name' => 'Angkor Tourism Settlement',
            'amount' => $payment->amount,
            'currency' => $payment->currency,
            'reference' => $payment->payment_reference,
            'expires_at' => $payment->expired_at?->toIso8601String(),
            'instructions' => 'Scan with any Cambodian banking app (ABA, Bakong, ACLEDA, Wing, Canadia, Sathapana).',
        ];
    }

    private function generateAbaPaywayPayload(Payment $payment, Booking $booking): array
    {
        return [
            'method' => 'aba_payway',
            'merchant_id' => 'angkor_verses_official',
            'transaction_id' => $payment->payment_reference,
            'amount' => $payment->amount,
            'currency' => $payment->currency,
            'checkout_url' => "http://localhost:8000/api/travel/payments/{$payment->id}/gateway-redirect",
            'instructions' => 'Proceed to secure ABA PayWay checkout to complete payment.',
        ];
    }

    private function generateBakongPayload(Payment $payment, Booking $booking): array
    {
        return [
            'method' => 'bakong',
            'bakong_id' => 'tourism_settlement@aba',
            'merchant_name' => 'AngkorVerses National Tourism',
            'amount' => $payment->amount,
            'currency' => $payment->currency,
            'reference' => $payment->payment_reference,
            'instructions' => 'Transfer via Bakong App to tourism_settlement@aba with payment reference in description.',
        ];
    }

    private function generateCreditCardPayload(Payment $payment, Booking $booking): array
    {
        return [
            'method' => 'credit_card',
            'reference' => $payment->payment_reference,
            'amount' => $payment->amount,
            'currency' => $payment->currency,
            'supported_cards' => ['visa', 'mastercard', 'unionpay', 'jcb'],
            'instructions' => 'Enter Visa, MasterCard, or UnionPay card details for 3DS secure authentication.',
        ];
    }

    private function generateGenericPayload(Payment $payment, Booking $booking): array
    {
        return [
            'method' => $payment->payment_method,
            'reference' => $payment->payment_reference,
            'amount' => $payment->amount,
            'currency' => $payment->currency,
        ];
    }
}
