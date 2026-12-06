<?php
declare(strict_types=1);

namespace Payment;

use Exception;
use InvalidArgumentException;
use RuntimeException;

require_once __DIR__ . '/config.php';
require_once __DIR__ . '/PaymentService.php';

/**
 * PaymentController.
 *
 * RESTful API Controller implemented in Native PHP for payment endpoints:
 * - POST /api/payments/create (Create dynamic KHQR or Card payment)
 * - GET  /api/payments/{id} (Get payment details)
 * - GET  /api/payments/{id}/status (Verify & get payment status)
 * - POST /api/payments/{id}/retry (Retry failed/expired payment)
 * - GET  /api/payments/config (Public bank parameters: merchant info, supported methods, currency)
 */
class PaymentController
{
    private PaymentService $service;
    private PaymentConfig $config;

    public function __construct(?PaymentService $service = null, ?PaymentConfig $config = null)
    {
        $this->config = $config ?? PaymentConfig::getInstance();
        $this->service = $service ?? new PaymentService($this->config);
    }

    /**
     * Send structured JSON response.
     */
    private function jsonResponse(array $data, int $statusCode = 200): void
    {
        if (!headers_sent()) {
            http_response_code($statusCode);
            header('Content-Type: application/json; charset=utf-8');
            header('X-Content-Type-Options: nosniff');
            header('Access-Control-Allow-Origin: *');
            header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
            header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With');
        }

        echo json_encode($data, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
        exit;
    }

    /**
     * Helper to return array or send JSON response depending on context.
     */
    private function respond(bool $success, mixed $data, string $message = '', int $status = 200): array
    {
        $payload = [
            'success' => $success,
            'message' => $message,
            'data'    => $data,
        ];

        // If invoked in standard web CLI / script mode without framework wrapper
        if (php_sapi_name() !== 'cli' && !defined('LARAVEL_START')) {
            $this->jsonResponse($payload, $status);
        }

        return $payload;
    }

    private function respondError(string $message, int $status = 400, ?array $errors = null): array
    {
        $payload = [
            'success' => false,
            'message' => $message,
            'errors'  => $errors,
        ];

        if (php_sapi_name() !== 'cli' && !defined('LARAVEL_START')) {
            $this->jsonResponse($payload, $status);
        }

        return $payload;
    }

    /**
     * Create payment.
     * POST /api/payments/create
     */
    public function create(array $input, ?int $userId = null): array
    {
        $bookingId = (int) ($input['booking_id'] ?? 0);
        if ($bookingId <= 0) {
            return $this->respondError('Booking ID is required.', 422);
        }

        $rawMethod = strtolower((string) ($input['payment_method'] ?? PaymentConfig::METHOD_KHQR));
        $method = match ($rawMethod) {
            'khqr', 'abapay_khqr' => PaymentConfig::METHOD_KHQR,
            'cards', 'credit_card', 'card' => PaymentConfig::METHOD_CARDS,
            default => $rawMethod,
        };

        if ($method !== PaymentConfig::METHOD_KHQR && $method !== PaymentConfig::METHOD_CARDS) {
            return $this->respondError("Invalid payment method '{$rawMethod}'. Only 'abapay_khqr' and 'cards' are accepted.", 422);
        }

        try {
            $params = [
                'booking_id'      => $bookingId,
                'amount'          => isset($input['amount']) ? (float) $input['amount'] : null,
                'currency'        => $input['currency'] ?? null,
                'user_id'         => $userId,
                'idempotency_key' => $input['idempotency_key'] ?? null,
            ];

            if ($method === PaymentConfig::METHOD_CARDS) {
                $result = $this->service->createCardPayment($params);
            } else {
                $result = $this->service->createKhqrPayment($params);
            }

            return $this->respond(true, $result, 'Payment initiated successfully.', 201);
        } catch (InvalidArgumentException $e) {
            return $this->respondError($e->getMessage(), 422);
        } catch (RuntimeException $e) {
            return $this->respondError($e->getMessage(), 502);
        } catch (Exception $e) {
            return $this->respondError('Payment initiation encountered an unexpected error.', 500);
        }
    }

    /**
     * Get payment details.
     * GET /api/payments/{id}
     */
    public function show(int|string $id, ?int $userId = null): array
    {
        $payment = is_numeric($id)
            ? $this->service->findPaymentById((int) $id)
            : $this->service->findPaymentByReference((string) $id);

        if (!$payment) {
            return $this->respondError("Payment record '{$id}' not found.", 404);
        }

        if ($userId === null || (int) $payment['user_id'] !== $userId) {
            return $this->respondError('Unauthorized to view this payment.', 403);
        }

        try {
            $booking = $this->service->getBooking((int) $payment['booking_id']);
            $gateway = json_decode($payment['provider_response'] ?? '{}', true);

            $data = [
                'payment' => [
                    'id'                => (int) $payment['id'],
                    'payment_reference' => $payment['payment_reference'],
                    'booking_id'        => (int) $payment['booking_id'],
                    'amount'            => (float) $payment['amount'],
                    'currency'          => $payment['currency'],
                    'payment_method'    => $payment['payment_method'],
                    'status'            => $payment['status'],
                    'paid_at'           => $payment['paid_at'],
                    'expired_at'        => $payment['expired_at'],
                    'created_at'        => $payment['created_at'],
                ],
                'booking' => [
                    'id'                => (int) $booking['id'],
                    'booking_reference' => $booking['booking_reference'],
                    'status'            => $booking['status'],
                    'payment_status'    => $booking['payment_status'],
                    'qr_code_token'     => $booking['qr_code_token'] ?? null,
                ],
                'gateway' => $gateway,
                'is_paid' => ($payment['status'] === PaymentConfig::STATUS_PAID),
            ];

            return $this->respond(true, $data, 'Payment details retrieved.');
        } catch (Exception $e) {
            return $this->respondError($e->getMessage(), 500);
        }
    }

    /**
     * Check payment status against bank gateway and update database.
     * GET /api/payments/{id}/status
     */
    public function status(int|string $id, ?int $userId = null, array $payload = [], bool $allowSimulation = false): array
    {
        $payment = is_numeric($id)
            ? $this->service->findPaymentById((int) $id)
            : $this->service->findPaymentByReference((string) $id);

        if (!$payment) {
            return $this->respondError("Payment record '{$id}' not found.", 404);
        }

        if ($userId === null || (int) $payment['user_id'] !== $userId) {
            return $this->respondError('Unauthorized to inspect this payment.', 403);
        }

        try {
            $settled = $this->service->verifyAndSettlePayment($payment['id'], $payload, $allowSimulation);

            $data = [
                'id'                => (int) $settled['payment']['id'],
                'payment_reference' => $settled['payment']['payment_reference'],
                'status'            => $settled['payment']['status'],
                'is_paid'           => ($settled['payment']['status'] === PaymentConfig::STATUS_PAID),
                'paid_at'           => $settled['payment']['paid_at'],
                'booking'           => [
                    'id'                => (int) $settled['booking']['id'],
                    'booking_reference' => $settled['booking']['booking_reference'],
                    'status'            => $settled['booking']['status'],
                    'payment_status'    => $settled['booking']['payment_status'],
                    'qr_code_token'     => $settled['booking']['qr_code_token'] ?? null,
                ],
            ];

            $message = $data['is_paid']
                ? 'Payment confirmed successfully.'
                : 'Payment is pending confirmation from the bank gateway.';

            return $this->respond(true, $data, $message);
        } catch (Exception $e) {
            return $this->respondError("Status check failed: {$e->getMessage()}", 500);
        }
    }

    /**
     * Retry failed or expired payment.
     * POST /api/payments/{id}/retry
     */
    public function retry(int|string $id, array $input = [], ?int $userId = null): array
    {
        $payment = is_numeric($id)
            ? $this->service->findPaymentById((int) $id)
            : $this->service->findPaymentByReference((string) $id);

        if (!$payment) {
            return $this->respondError("Payment record '{$id}' not found.", 404);
        }

        if ($userId === null || (int) $payment['user_id'] !== $userId) {
            return $this->respondError('Unauthorized to retry this payment.', 403);
        }

        try {
            $result = $this->service->retryPayment((int) $payment['id'], $userId);
            return $this->respond(true, $result, 'New payment session created.', 201);
        } catch (InvalidArgumentException $e) {
            return $this->respondError($e->getMessage(), 422);
        } catch (Exception $e) {
            return $this->respondError("Payment retry failed: {$e->getMessage()}", 500);
        }
    }

    /**
     * Public gateway parameters (NEVER returning secret keys).
     * GET /api/payments/config
     */
    public function configInfo(): array
    {
        return $this->respond(true, $this->config->getPublicConfig(), 'Payment configuration retrieved.');
    }

    /**
     * Standalone dispatcher when invoked directly via HTTP.
     */
    public function handleRequest(): void
    {
        $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
        if ($method === 'OPTIONS') {
            $this->jsonResponse(['status' => 'OK'], 200);
        }

        $uri = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?? '/';
        $input = json_decode((string) file_get_contents('php://input'), true) ?? $_POST;

        // Route matching
        if (preg_match('#/api/payments/create$#', $uri) && $method === 'POST') {
            $this->create($input);
        } elseif (preg_match('#/api/payments/config$#', $uri) && $method === 'GET') {
            $this->configInfo();
        } elseif (preg_match('#/api/payments/([0-9]+)/status$#', $uri, $m) && $method === 'GET') {
            $this->status((int) $m[1]);
        } elseif (preg_match('#/api/payments/([0-9]+)/retry$#', $uri, $m) && $method === 'POST') {
            $this->retry((int) $m[1], $input);
        } elseif (preg_match('#/api/payments/([0-9]+)$#', $uri, $m) && $method === 'GET') {
            $this->show((int) $m[1]);
        } else {
            $this->respondError('Endpoint not found.', 404);
        }
    }
}
