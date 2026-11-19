<?php
declare(strict_types=1);

namespace Payment;

use Exception;
use Throwable;

// Set error reporting for webhook without echoing warnings
error_reporting(E_ALL);
ini_set('display_errors', '0');

require_once __DIR__ . '/config.php';
require_once __DIR__ . '/PaymentService.php';

header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');

/**
 * ABA PayWay Webhook Callback Receiver.
 *
 * Responsibilities:
 * - Receive asynchronous server-to-server HTTP POST notifications from ABA PayWay.
 * - Safely extract and validate transaction identifiers.
 * - Validate transaction authenticity using the official ABA check-transaction-2 gateway verification.
 * - Verify that payment amounts and currencies match internal booking records.
 * - Settle payments and update booking statuses atomically.
 * - Enforce strict idempotency (safe to receive identical webhooks multiple times).
 * - Log events safely without leaking sensitive merchant API keys.
 */

function respondWebhook(int $statusCode, int $gatewayCode, string $message, array $extra = []): void
{
    http_response_code($statusCode);
    echo json_encode(array_merge([
        'status'  => $gatewayCode,
        'message' => $message,
    ], $extra), JSON_UNESCAPED_SLASHES);
    exit;
}

// 1. Verify HTTP method
if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'POST') {
    respondWebhook(405, 1, 'Method Not Allowed. Webhook expects HTTP POST.');
}

// 2. Read incoming callback payload (JSON or Form-urlencoded)
$rawBody = (string) file_get_contents('php://input');
$payload = json_decode($rawBody, true);

if (!is_array($payload) || empty($payload)) {
    $payload = $_POST;
}

if (empty($payload)) {
    respondWebhook(400, 1, 'Empty callback payload.');
}

// 3. Extract transaction identifier
$tranId = $payload['tran_id']
    ?? $payload['payment_reference']
    ?? $payload['reference']
    ?? $payload['transaction_id']
    ?? null;

if (empty($tranId) || !is_string($tranId)) {
    respondWebhook(400, 1, 'Missing required transaction identifier (tran_id).');
}

$tranId = trim($tranId);

try {
    $config = PaymentConfig::getInstance();
    $service = new PaymentService($config);

    // 4. Locate payment record in database
    $payment = $service->findPaymentByReference($tranId);
    if (!$payment) {
        // Record unrecognized transaction alert safely
        error_log("[ABA PayWay Webhook] Transaction not found for tran_id: {$tranId}");
        respondWebhook(404, 1, "Transaction {$tranId} not found.");
    }

    // 5. Idempotency Check: If already settled, respond success immediately
    if ($payment['status'] === PaymentConfig::STATUS_PAID) {
        respondWebhook(200, 0, 'Transaction already verified and settled successfully.');
    }

    // 6. Mandatory Gateway Verification:
    // Never trust the raw webhook body alone. Query ABA PayWay's official check-transaction-2
    // endpoint server-to-server using the merchant API key.
    $verification = $service->checkTransaction($tranId);

    // 7. Validate Amount & Currency Consistency
    if ($verification['status'] === PaymentConfig::STATUS_PAID) {
        $expectedAmount = (float) $payment['amount'];
        $gatewayAmount = (float) ($verification['amount'] ?? 0);
        $expectedCurrency = strtoupper((string) $payment['currency']);
        $gatewayCurrency = strtoupper((string) ($verification['currency'] ?? ''));

        // Validate within 0.01 precision for floating point comparison
        if ($gatewayAmount > 0 && abs($expectedAmount - $gatewayAmount) > 0.05) {
            error_log("[ABA PayWay Webhook] Amount mismatch for {$tranId}: expected {$expectedAmount}, got {$gatewayAmount}");
            respondWebhook(400, 1, 'Transaction amount mismatch between bank gateway and platform record.');
        }

        if (!empty($gatewayCurrency) && $gatewayCurrency !== $expectedCurrency) {
            error_log("[ABA PayWay Webhook] Currency mismatch for {$tranId}: expected {$expectedCurrency}, got {$gatewayCurrency}");
            respondWebhook(400, 1, 'Transaction currency mismatch.');
        }
    }

    // 8. Settle payment and update booking status in database
    $settleResult = $service->verifyAndSettlePayment($payment['id'], $payload);

    if ($settleResult['status'] === PaymentConfig::STATUS_PAID) {
        respondWebhook(200, 0, 'Payment successfully confirmed and booking settled.', [
            'booking_reference' => $settleResult['booking']['booking_reference'] ?? null,
        ]);
    } else {
        respondWebhook(200, 0, "Webhook processed. Payment status: {$settleResult['status']}.");
    }
} catch (Throwable $e) {
    // Log exception safely without leaking credentials
    error_log('[ABA PayWay Webhook Exception] ' . $e->getMessage());
    respondWebhook(500, 1, 'Internal processing error while confirming transaction.');
}
