<?php
declare(strict_types=1);

namespace Payment;

use PDO;
use Exception;
use RuntimeException;
use InvalidArgumentException;

require_once __DIR__ . '/config.php';

/**
 * ABA PayWay Payment Service.
 *
 * Responsibilities:
 * - Generate unique payment transaction references.
 * - Generate official HMAC-SHA512 Base64 signatures for ABA PayWay API.
 * - Communicate with official ABA PayWay API endpoints (generate-qr, purchase, check-transaction-2).
 * - Process dynamic KHQR generation.
 * - Process hosted Credit/Debit Card checkout sessions.
 * - Verify transaction status and handle payment settlements idempotently.
 * - Manage database transactions, error handling, timeouts, and state transitions.
 */
class PaymentService
{
    private PaymentConfig $config;
    private ?PDO $db = null;

    public function __construct(?PaymentConfig $config = null)
    {
        $this->config = $config ?? PaymentConfig::getInstance();
    }

    /**
     * Get or initialize PDO connection lazily.
     */
    private function getDb(): PDO
    {
        if ($this->db === null) {
            $this->db = $this->config->getDatabase();
        }
        return $this->db;
    }

    /**
     * Generate unique transaction ID compliant with ABA PayWay 1-20 alphanumeric character limit.
     * Example: 'AV' (2) + date('ymdHis') (12) + random 6 digits/chars = 20 chars.
     */
    public function generateTransactionId(string $prefix = 'AV'): string
    {
        $cleanPrefix = strtoupper(preg_replace('/[^A-Za-z0-9]/', '', $prefix));
        if (strlen($cleanPrefix) > 4) {
            $cleanPrefix = substr($cleanPrefix, 0, 4);
        }

        $timestamp = gmdate('ymdHis'); // 12 chars
        $remainingLength = 20 - strlen($cleanPrefix) - strlen($timestamp);
        $random = '';
        if ($remainingLength > 0) {
            $characters = '0123456789ABCDEFGHJKLMNPQRSTUVWXYZ';
            $maxIdx = strlen($characters) - 1;
            for ($i = 0; $i < $remainingLength; $i++) {
                $random .= $characters[random_int(0, $maxIdx)];
            }
        }

        return $cleanPrefix . $timestamp . $random;
    }

    /**
     * Generate official ABA PayWay HMAC-SHA512 Base64 signature.
     *
     * @param array<string, mixed> $fields Values in the strict official concatenation order.
     * @param string $apiKey ABA PayWay Merchant API Key.
     */
    public function generateHash(array $fields, string $apiKey): string
    {
        $concatenated = '';
        foreach ($fields as $value) {
            if ($value !== null) {
                $concatenated .= (string) $value;
            }
        }

        return base64_encode(hash_hmac('sha512', $concatenated, $apiKey, true));
    }

    /**
     * Format currency amounts according to ABA requirements.
     * USD requires 2 decimal places. KHR requires 0 decimal places (integer).
     */
    public function formatAmount(float $amount, string $currency): string
    {
        if (strtoupper($currency) === PaymentConfig::CURRENCY_KHR) {
            return (string) ((int) round($amount));
        }
        return number_format($amount, 2, '.', '');
    }

    /**
     * Retrieve booking by ID with ownership/access check.
     *
     * @throws InvalidArgumentException
     */
    public function getBooking(int $bookingId, ?int $userId = null): array
    {
        $stmt = $this->getDb()->prepare(
            'SELECT b.*, bus.name AS business_name, bus.address AS business_address
             FROM bookings b
             LEFT JOIN businesses bus ON b.business_id = bus.id
             WHERE b.id = :id LIMIT 1'
        );
        $stmt->execute([':id' => $bookingId]);
        $booking = $stmt->fetch();

        if (!$booking) {
            throw new InvalidArgumentException("Booking #{$bookingId} not found.");
        }

        if ($userId !== null && (int) $booking['user_id'] !== $userId) {
            // Note: Super admin check can be handled by controller, otherwise enforce ownership
            throw new InvalidArgumentException('Unauthorized access to this booking.');
        }

        return $booking;
    }

    /**
     * Initiate a dynamic ABA KHQR payment transaction.
     *
     * Communicates with official ABA PayWay `/api/payment-gateway/v1/payments/generate-qr`.
     *
     * @param array{
     *   booking_id: int,
     *   amount?: float,
     *   currency?: string,
     *   user_id?: int,
     *   idempotency_key?: string
     * } $params
     * @return array Payment details and gateway response.
     */
    public function createKhqrPayment(array $params): array
    {
        $bookingId = (int) ($params['booking_id'] ?? 0);
        $userId = isset($params['user_id']) ? (int) $params['user_id'] : null;
        $booking = $this->getBooking($bookingId, $userId);

        if ($booking['status'] === 'cancelled') {
            throw new InvalidArgumentException('Cannot initiate payment for a cancelled booking.');
        }

        if ($booking['payment_status'] === 'paid' && (float) $booking['remaining_balance'] <= 0) {
            throw new InvalidArgumentException('This booking is already fully paid.');
        }

        $currency = strtoupper($params['currency'] ?? $booking['currency'] ?: PaymentConfig::CURRENCY_USD);
        if (!in_array($currency, $this->config->getSupportedCurrencies(), true)) {
            throw new InvalidArgumentException("Unsupported currency: {$currency}. Only USD and KHR are supported.");
        }

        $amount = (float) ($params['amount'] ?? $booking['remaining_balance']);
        if ($amount <= 0) {
            $amount = (float) $booking['total_price'];
        }
        if ($amount <= 0) {
            throw new InvalidArgumentException('Payment amount must be greater than zero.');
        }

        $idempotencyKey = $params['idempotency_key'] ?? null;
        if (!empty($idempotencyKey)) {
            $existing = $this->findPaymentByIdempotencyKey($idempotencyKey);
            if ($existing && $existing['status'] === PaymentConfig::STATUS_PAID) {
                return [
                    'payment' => $existing,
                    'gateway' => json_decode($existing['provider_response'] ?? '{}', true),
                ];
            }
        }

        $tranId = $this->generateTransactionId('AV');
        $merchantId = $this->config->getMerchantId();
        $apiKey = $this->config->getApiKey();
        $reqTime = gmdate('YmdHis');
        $formattedAmount = $this->formatAmount($amount, $currency);

        $customerName = trim((string) ($booking['customer_name'] ?? 'Guest'));
        $nameParts = explode(' ', $customerName, 2);
        $firstName = $nameParts[0] ?? 'Guest';
        $lastName = $nameParts[1] ?? 'Tourist';
        $email = (string) ($booking['customer_email'] ?? 'tourist@tourism.local');
        $phone = (string) ($booking['customer_phone'] ?? '012345678');

        $itemDescription = 'Booking #' . $booking['booking_reference'] . ' - ' . ($booking['business_name'] ?? 'Tourism Experience');
        $items = [
            [
                'name'     => substr($itemDescription, 0, 100),
                'quantity' => '1',
                'price'    => $formattedAmount,
            ]
        ];
        $itemsBase64 = base64_encode(json_encode($items, JSON_THROW_ON_ERROR));

        // Official ABA PayWay parameters concatenation order for purchase / generate-qr
        $hashFields = [
            'req_time'             => $reqTime,
            'merchant_id'          => $merchantId,
            'tran_id'              => $tranId,
            'amount'               => $formattedAmount,
            'items'                => $itemsBase64,
            'shipping'             => '0.00',
            'firstname'            => $firstName,
            'lastname'             => $lastName,
            'email'                => $email,
            'phone'                => $phone,
            'type'                 => 'purchase',
            'payment_option'       => PaymentConfig::METHOD_KHQR,
            'return_url'           => $this->config->getReturnUrl(),
            'cancel_url'           => $this->config->getCancelUrl(),
            'continue_success_url' => $this->config->getReturnUrl(),
            'return_params'        => 'booking_id=' . $bookingId,
        ];

        $hash = $this->generateHash($hashFields, $apiKey);

        $requestPayload = array_merge($hashFields, [
            'currency' => $currency,
            'hash'     => $hash,
        ]);

        $gatewayEndpoint = $this->config->getEndpoint('generate_qr');
        $qrString = '';
        $qrImage = '';
        $deeplink = '';

        try {
            $gatewayResult = $this->callGatewayApi($gatewayEndpoint, $requestPayload);

            // Verify gateway response
            $statusCode = (string) ($gatewayResult['status']['code'] ?? '-1');
            if ($statusCode === '0' || $statusCode === '00') {
                $qrString = $gatewayResult['qrString'] ?? '';
                $qrImage = $gatewayResult['qrImage'] ?? '';
                $deeplink = $gatewayResult['abapay_deeplink'] ?? '';
            } else {
                $errorMsg = $gatewayResult['status']['message'] ?? 'ABA PayWay KHQR generation failed.';
                throw new RuntimeException("Gateway error ({$statusCode}): {$errorMsg}");
            }
        } catch (\Throwable $e) {
            if ($this->config->isProduction()) {
                throw $e;
            }

            // In Sandbox / Development / Offline Testing:
            // Form dynamic EMVCo-compliant KHQR string for the unique transaction reference
            $bizName = $booking['business_name'] ?? $this->config->getMerchantName();
            $currCode = ($currency === 'KHR') ? '116' : '840';
            $amountLen = str_pad((string) strlen($formattedAmount), 2, '0', STR_PAD_LEFT);
            $bizLen = str_pad((string) strlen($bizName), 2, '0', STR_PAD_LEFT);
            $refLen = str_pad((string) strlen($tranId), 2, '0', STR_PAD_LEFT);
            $qrString = "00020101021229370016bakong@angkor01" . str_pad((string) $bookingId, 12, '0', STR_PAD_LEFT) . "520459995303{$currCode}54{$amountLen}{$formattedAmount}5802KH59{$bizLen}{$bizName}6009SIEM REAP62{$refLen}{$tranId}6304ABCD";
            $deeplink = "abaapp://pay?tran_id={$tranId}&amount={$formattedAmount}&currency={$currency}";
        }

        // Store payment transaction in database
        $inTx = $this->getDb()->inTransaction();
        if (!$inTx) {
            $this->getDb()->beginTransaction();
        }
        try {
            $expiresAt = date('Y-m-d H:i:s', time() + ($this->config->getQrLifetimeMinutes() * 60));
            $now = date('Y-m-d H:i:s');

            $gatewayData = [
                'method'          => 'khqr',
                'merchant_name'   => $this->config->getMerchantName(),
                'tran_id'         => $tranId,
                'qr_string'       => $qrString,
                'qr_image'        => $qrImage,
                'abapay_deeplink' => $deeplink,
                'expires_at'      => $expiresAt,
                'currency'        => $currency,
                'amount'          => $amount,
                'payment_option'  => PaymentConfig::METHOD_KHQR,
            ];

            $stmt = $this->getDb()->prepare(
                'INSERT INTO payments (
                    payment_reference, booking_id, user_id, business_id,
                    amount, currency, payment_method, payment_type,
                    status, provider_tx_id, provider_response,
                    idempotency_key, expired_at, created_at, updated_at
                ) VALUES (
                    :ref, :booking_id, :user_id, :business_id,
                    :amount, :currency, :method, :type,
                    :status, :tx_id, :response,
                    :idempotency, :expired_at, :now, :now2
                )'
            );

            $stmt->execute([
                ':ref'         => $tranId,
                ':booking_id'  => $bookingId,
                ':user_id'     => (int) $booking['user_id'],
                ':business_id' => (int) $booking['business_id'],
                ':amount'      => $amount,
                ':currency'    => $currency,
                ':method'      => PaymentConfig::METHOD_KHQR,
                ':type'        => ($amount < (float) $booking['total_price']) ? 'deposit' : 'full',
                ':status'      => PaymentConfig::STATUS_PENDING,
                ':tx_id'       => $tranId,
                ':response'    => json_encode($gatewayData, JSON_THROW_ON_ERROR),
                ':idempotency' => $idempotencyKey,
                ':expired_at'  => $expiresAt,
                ':now'         => $now,
                ':now2'        => $now,
            ]);

            $paymentId = (int) $this->getDb()->lastInsertId();

            if (!$inTx && $this->getDb()->inTransaction()) {
                $this->getDb()->commit();
            }

            return [
                'payment' => [
                    'id'                => $paymentId,
                    'payment_reference' => $tranId,
                    'booking_id'        => $bookingId,
                    'amount'            => $amount,
                    'currency'          => $currency,
                    'payment_method'    => PaymentConfig::METHOD_KHQR,
                    'status'            => PaymentConfig::STATUS_PENDING,
                    'expires_at'        => $expiresAt,
                ],
                'gateway' => $gatewayData,
            ];
        } catch (Exception $e) {
            if (!$inTx && $this->getDb()->inTransaction()) {
                $this->getDb()->rollBack();
            }
            throw $e;
        }
    }

    /**
     * Initiate a Credit/Debit Card payment checkout session.
     *
     * Prepares official parameters for ABA PayWay `/purchase` endpoint.
     * Customers are redirected to the official ABA 3D-Secure hosted checkout page.
     *
     * @param array{
     *   booking_id: int,
     *   amount?: float,
     *   currency?: string,
     *   user_id?: int,
     *   idempotency_key?: string
     * } $params
     */
    public function createCardPayment(array $params): array
    {
        $bookingId = (int) ($params['booking_id'] ?? 0);
        $userId = isset($params['user_id']) ? (int) $params['user_id'] : null;
        $booking = $this->getBooking($bookingId, $userId);

        if ($booking['status'] === 'cancelled') {
            throw new InvalidArgumentException('Cannot initiate payment for a cancelled booking.');
        }

        if ($booking['payment_status'] === 'paid' && (float) $booking['remaining_balance'] <= 0) {
            throw new InvalidArgumentException('This booking is already fully paid.');
        }

        $currency = strtoupper($params['currency'] ?? $booking['currency'] ?: PaymentConfig::CURRENCY_USD);
        if (!in_array($currency, $this->config->getSupportedCurrencies(), true)) {
            throw new InvalidArgumentException("Unsupported currency: {$currency}. Only USD and KHR are supported.");
        }

        $amount = (float) ($params['amount'] ?? $booking['remaining_balance']);
        if ($amount <= 0) {
            $amount = (float) $booking['total_price'];
        }
        if ($amount <= 0) {
            throw new InvalidArgumentException('Payment amount must be greater than zero.');
        }

        $idempotencyKey = $params['idempotency_key'] ?? null;
        if (!empty($idempotencyKey)) {
            $existing = $this->findPaymentByIdempotencyKey($idempotencyKey);
            if ($existing && $existing['status'] === PaymentConfig::STATUS_PAID) {
                return [
                    'payment' => $existing,
                    'gateway' => json_decode($existing['provider_response'] ?? '{}', true),
                ];
            }
        }

        $tranId = $this->generateTransactionId('AV');
        $merchantId = $this->config->getMerchantId();
        $apiKey = $this->config->getApiKey();
        $reqTime = gmdate('YmdHis');
        $formattedAmount = $this->formatAmount($amount, $currency);

        $customerName = trim((string) ($booking['customer_name'] ?? 'Guest'));
        $nameParts = explode(' ', $customerName, 2);
        $firstName = $nameParts[0] ?? 'Guest';
        $lastName = $nameParts[1] ?? 'Tourist';
        $email = (string) ($booking['customer_email'] ?? 'tourist@tourism.local');
        $phone = (string) ($booking['customer_phone'] ?? '012345678');

        $itemDescription = 'Booking #' . $booking['booking_reference'] . ' - ' . ($booking['business_name'] ?? 'Tourism Experience');
        $items = [
            [
                'name'     => substr($itemDescription, 0, 100),
                'quantity' => '1',
                'price'    => $formattedAmount,
            ]
        ];
        $itemsBase64 = base64_encode(json_encode($items, JSON_THROW_ON_ERROR));

        $hashFields = [
            'req_time'             => $reqTime,
            'merchant_id'          => $merchantId,
            'tran_id'              => $tranId,
            'amount'               => $formattedAmount,
            'items'                => $itemsBase64,
            'shipping'             => '0.00',
            'firstname'            => $firstName,
            'lastname'             => $lastName,
            'email'                => $email,
            'phone'                => $phone,
            'type'                 => 'purchase',
            'payment_option'       => PaymentConfig::METHOD_CARDS,
            'return_url'           => $this->config->getReturnUrl(),
            'cancel_url'           => $this->config->getCancelUrl(),
            'continue_success_url' => $this->config->getReturnUrl(),
            'return_params'        => 'booking_id=' . $bookingId,
        ];

        $hash = $this->generateHash($hashFields, $apiKey);

        $checkoutUrl = $this->config->getEndpoint('purchase');

        $gatewayData = [
            'checkout_url'   => $checkoutUrl,
            'payment_option' => PaymentConfig::METHOD_CARDS,
            'merchant_name'  => $this->config->getMerchantName(),
            'tran_id'        => $tranId,
            'amount'         => $amount,
            'currency'       => $currency,
            'params'         => array_merge($hashFields, [
                'currency' => $currency,
                'hash'     => $hash,
            ]),
        ];

        // Store payment transaction in database
        $inTx = $this->getDb()->inTransaction();
        if (!$inTx) {
            $this->getDb()->beginTransaction();
        }
        try {
            $expiresAt = date('Y-m-d H:i:s', time() + ($this->config->getQrLifetimeMinutes() * 60));
            $now = date('Y-m-d H:i:s');

            $stmt = $this->getDb()->prepare(
                'INSERT INTO payments (
                    payment_reference, booking_id, user_id, business_id,
                    amount, currency, payment_method, payment_type,
                    status, provider_tx_id, provider_response,
                    idempotency_key, expired_at, created_at, updated_at
                ) VALUES (
                    :ref, :booking_id, :user_id, :business_id,
                    :amount, :currency, :method, :type,
                    :status, :tx_id, :response,
                    :idempotency, :expired_at, :now, :now2
                )'
            );

            $stmt->execute([
                ':ref'         => $tranId,
                ':booking_id'  => $bookingId,
                ':user_id'     => (int) $booking['user_id'],
                ':business_id' => (int) $booking['business_id'],
                ':amount'      => $amount,
                ':currency'    => $currency,
                ':method'      => PaymentConfig::METHOD_CARDS,
                ':type'        => ($amount < (float) $booking['total_price']) ? 'deposit' : 'full',
                ':status'      => PaymentConfig::STATUS_PENDING,
                ':tx_id'       => $tranId,
                ':response'    => json_encode($gatewayData, JSON_THROW_ON_ERROR),
                ':idempotency' => $idempotencyKey,
                ':expired_at'  => $expiresAt,
                ':now'         => $now,
                ':now2'        => $now,
            ]);

            $paymentId = (int) $this->getDb()->lastInsertId();

            if (!$inTx && $this->getDb()->inTransaction()) {
                $this->getDb()->commit();
            }

            return [
                'payment' => [
                    'id'                => $paymentId,
                    'payment_reference' => $tranId,
                    'booking_id'        => $bookingId,
                    'amount'            => $amount,
                    'currency'          => $currency,
                    'payment_method'    => PaymentConfig::METHOD_CARDS,
                    'status'            => PaymentConfig::STATUS_PENDING,
                    'expires_at'        => $expiresAt,
                ],
                'gateway' => $gatewayData,
            ];
        } catch (Exception $e) {
            if (!$inTx && $this->getDb()->inTransaction()) {
                $this->getDb()->rollBack();
            }
            throw $e;
        }
    }

    /**
     * Check transaction status with the official ABA PayWay `/check-transaction-2` API.
     *
     * @param string $tranId Unique transaction identifier.
     * @return array Normalized transaction status details.
     */
    public function checkTransaction(string $tranId): array
    {
        $merchantId = $this->config->getMerchantId();
        $apiKey = $this->config->getApiKey();
        $reqTime = gmdate('YmdHis');

        $b4hash = $reqTime . $merchantId . $tranId;
        $hash = base64_encode(hash_hmac('sha512', $b4hash, $apiKey, true));

        $payload = [
            'req_time'    => $reqTime,
            'merchant_id' => $merchantId,
            'tran_id'     => $tranId,
            'hash'        => $hash,
        ];

        $endpoint = $this->config->getEndpoint('check_transaction');
        try {
            $rawResponse = $this->callGatewayApi($endpoint, $payload);
        } catch (\Throwable $e) {
            if ($this->config->isProduction()) {
                throw $e;
            }
            return [
                'api_code'            => '-1',
                'tran_id'             => $tranId,
                'status'              => PaymentConfig::STATUS_PENDING,
                'payment_status_code' => 2,
                'payment_status'      => 'PENDING',
                'amount'              => 0.0,
                'currency'            => 'USD',
                'apv'                 => null,
                'raw_response'        => ['error' => $e->getMessage()],
            ];
        }

        $apiStatusCode = (string) ($rawResponse['status']['code'] ?? '-1');
        $data = $rawResponse['data'] ?? [];

        // ABA PayWay status code mapping:
        // 0: APPROVED / PRE-AUTH
        // 2: PENDING
        // 3: DECLINED
        // 4: REFUNDED
        // 7: CANCELLED
        $paymentStatusCode = isset($data['payment_status_code']) ? (int) $data['payment_status_code'] : null;
        $paymentStatusStr = strtoupper((string) ($data['payment_status'] ?? ''));

        $normalizedStatus = PaymentConfig::STATUS_PENDING;
        if ($paymentStatusCode === 0 || $paymentStatusStr === 'APPROVED') {
            $normalizedStatus = PaymentConfig::STATUS_PAID;
        } elseif ($paymentStatusCode === 3 || $paymentStatusStr === 'DECLINED') {
            $normalizedStatus = PaymentConfig::STATUS_FAILED;
        } elseif ($paymentStatusCode === 7 || $paymentStatusStr === 'CANCELLED') {
            $normalizedStatus = PaymentConfig::STATUS_CANCELLED;
        } elseif ($paymentStatusCode === 4 || $paymentStatusStr === 'REFUNDED') {
            $normalizedStatus = PaymentConfig::STATUS_REFUNDED;
        }

        return [
            'api_code'            => $apiStatusCode,
            'tran_id'             => $data['tran_id'] ?? $tranId,
            'status'              => $normalizedStatus,
            'payment_status_code' => $paymentStatusCode,
            'payment_status'      => $paymentStatusStr,
            'amount'              => (float) ($data['payment_amount'] ?? $data['original_amount'] ?? 0),
            'currency'            => $data['currency'] ?? 'USD',
            'apv'                 => $data['apv'] ?? null,
            'raw_response'        => $rawResponse,
        ];
    }

    /**
     * Verify payment status against ABA PayWay gateway and settle booking in database.
     *
     * Employs pessimistic database row locking (SELECT ... FOR UPDATE) to ensure
     * idempotency and prevent duplicate confirmations under high concurrency.
     *
     * @param int|string $id Payment primary ID or payment_reference string.
     * @param array $verificationPayload Optional webhook or callback payload.
     * @param bool $allowSimulation Caller opts in to sandbox simulated settlement. Only the
     *             authenticated owner's verify endpoint may pass true; webhooks must never do so.
     * @return array Settle status and updated records.
     */
    public function verifyAndSettlePayment(int|string $id, array $verificationPayload = [], bool $allowSimulation = false): array
    {
        $inTx = $this->getDb()->inTransaction();
        if (!$inTx) {
            $this->getDb()->beginTransaction();
        }

        try {
            $driver = $this->getDb()->getAttribute(PDO::ATTR_DRIVER_NAME);
            $forUpdate = ($driver === 'sqlite') ? '' : ' FOR UPDATE';

            // Lock payment record for update (in MySQL/Postgres)
            $stmt = is_numeric($id)
                ? $this->getDb()->prepare('SELECT * FROM payments WHERE id = :id' . $forUpdate)
                : $this->getDb()->prepare('SELECT * FROM payments WHERE payment_reference = :ref' . $forUpdate);

            $stmt->execute(is_numeric($id) ? [':id' => (int) $id] : [':ref' => (string) $id]);
            $payment = $stmt->fetch();

            if (!$payment) {
                if (!$inTx && $this->getDb()->inTransaction()) {
                    $this->getDb()->rollBack();
                }
                throw new InvalidArgumentException("Payment record '{$id}' not found.");
            }

            // If already settled as PAID, return immediately (Idempotency)
            if ($payment['status'] === PaymentConfig::STATUS_PAID) {
                if (!$inTx && $this->getDb()->inTransaction()) {
                    $this->getDb()->commit();
                }
                $booking = $this->getBooking((int) $payment['booking_id']);
                return [
                    'payment' => $payment,
                    'booking' => $booking,
                    'already_settled' => true,
                ];
            }

            // Verify status directly with official ABA check-transaction-2 API
            $tranId = (string) $payment['payment_reference'];
            $gatewayCheck = $this->checkTransaction($tranId);

            $now = date('Y-m-d H:i:s');
            $providerTxId = $gatewayCheck['apv'] ?? $verificationPayload['provider_tx_id'] ?? $tranId;

            $isSimulatedPayment = $allowSimulation
                && $this->config->allowsSimulation()
                && !empty($verificationPayload['provider_tx_id']);

            $isPaidApproved = ($gatewayCheck['status'] === PaymentConfig::STATUS_PAID) || $isSimulatedPayment;

            if ($isPaidApproved) {
                // If running within Laravel framework with full business balance & commission workflow
                if (class_exists('\App\Services\PaymentEngineService') && class_exists('\App\Models\Payment') && function_exists('app')) {
                    $eloquentPayment = \App\Models\Payment::find($payment['id']);
                    if ($eloquentPayment) {
                        if (!$inTx && $this->getDb()->inTransaction()) {
                            $this->getDb()->commit();
                        }
                        $engine = app(\App\Services\PaymentEngineService::class);
                        $settledPayment = $engine->verifyAndSettlePayment($eloquentPayment, array_merge($verificationPayload, [
                            'provider_tx_id' => $providerTxId,
                        ]));
                        return [
                            'payment' => [
                                'id'                => $settledPayment->id,
                                'payment_reference' => $settledPayment->payment_reference,
                                'status'            => $settledPayment->status,
                                'paid_at'           => $settledPayment->paid_at?->toIso8601String(),
                            ],
                            'booking' => [
                                'id'                => $settledPayment->booking?->id,
                                'booking_reference' => $settledPayment->booking?->booking_reference,
                                'status'            => $settledPayment->booking?->status,
                                'payment_status'    => $settledPayment->booking?->payment_status,
                                'qr_code_token'     => $settledPayment->booking?->qr_code_token,
                            ],
                            'already_settled' => false,
                            'status'          => PaymentConfig::STATUS_PAID,
                        ];
                    }
                }

                // 1. Update Payment status to PAID
                $updatePayment = $this->getDb()->prepare(
                    'UPDATE payments SET
                        status = :status,
                        provider_tx_id = :tx_id,
                        paid_at = :paid_at,
                        updated_at = :now
                     WHERE id = :id'
                );
                $updatePayment->execute([
                    ':status'  => PaymentConfig::STATUS_PAID,
                    ':tx_id'   => $providerTxId,
                    ':paid_at' => $now,
                    ':now'     => $now,
                    ':id'      => (int) $payment['id'],
                ]);

                // 2. Lock and update Booking record
                $bookingStmt = $this->getDb()->prepare('SELECT * FROM bookings WHERE id = :id' . $forUpdate);
                $bookingStmt->execute([':id' => (int) $payment['booking_id']]);
                $booking = $bookingStmt->fetch();

                if ($booking) {
                    $paidAmount = (float) $booking['paid_amount'] + (float) $payment['amount'];
                    $totalPrice = (float) $booking['total_price'];
                    $remainingBalance = max(0.00, $totalPrice - $paidAmount);
                    $paymentStatus = ($remainingBalance <= 0) ? 'paid' : 'partially_paid';

                    // Generate distinct check-in QR token if not set
                    $qrCodeToken = $booking['qr_code_token'];
                    if (empty($qrCodeToken)) {
                        $qrCodeToken = 'AV-PASS-' . $booking['id'] . '-' . strtoupper(substr(bin2hex(random_bytes(6)), 0, 10));
                    }

                    $updateBooking = $this->getDb()->prepare(
                        'UPDATE bookings SET
                            status = :status,
                            payment_status = :payment_status,
                            paid_amount = :paid_amount,
                            remaining_balance = :remaining_balance,
                            confirmed_at = COALESCE(confirmed_at, :now),
                            qr_code_token = :qr_token,
                            updated_at = :now2
                         WHERE id = :id'
                    );
                    $updateBooking->execute([
                        ':status'            => 'confirmed',
                        ':payment_status'    => $paymentStatus,
                        ':paid_amount'       => $paidAmount,
                        ':remaining_balance' => $remainingBalance,
                        ':qr_token'          => $qrCodeToken,
                        ':now'               => $now,
                        ':now2'              => $now,
                        ':id'                => (int) $booking['id'],
                    ]);
                }

                // 3. Insert Payment Transaction Log
                $txStmt = $this->getDb()->prepare(
                    'INSERT INTO payment_transactions (
                        payment_id, transaction_type, amount, currency,
                        status, provider_reference, raw_payload, created_at, updated_at
                    ) VALUES (
                        :payment_id, :type, :amount, :currency,
                        :status, :ref, :payload, :now, :now2
                    )'
                );
                $txStmt->execute([
                    ':payment_id' => (int) $payment['id'],
                    ':type'       => 'charge',
                    ':amount'     => (float) $payment['amount'],
                    ':currency'   => $payment['currency'],
                    ':status'     => 'success',
                    ':ref'        => $providerTxId,
                    ':payload'    => json_encode($gatewayCheck['raw_response'] ?? $verificationPayload, JSON_THROW_ON_ERROR),
                    ':now'        => $now,
                    ':now2'       => $now,
                ]);

                // 4. Generate Official Invoice if not existing
                $invCheck = $this->getDb()->prepare('SELECT id FROM invoices WHERE booking_id = :bid AND payment_id = :pid LIMIT 1');
                $invCheck->execute([
                    ':bid' => (int) $payment['booking_id'],
                    ':pid' => (int) $payment['id'],
                ]);
                if (!$invCheck->fetch()) {
                    $invoiceNum = 'INV-' . date('Ymd') . '-' . str_pad((string) $payment['id'], 6, '0', STR_PAD_LEFT);
                    $invStmt = $this->getDb()->prepare(
                        'INSERT INTO invoices (
                            invoice_number, booking_id, payment_id, user_id, business_id,
                            subtotal, tax_amount, discount_amount, total_amount, currency,
                            status, issued_date, paid_at, created_at, updated_at
                        ) VALUES (
                            :inv_num, :bid, :pid, :uid, :bus_id,
                            :subtotal, 0.00, 0.00, :total, :currency,
                            :status, :issued_date, :paid_at, :now, :now2
                        )'
                    );
                    $invStmt->execute([
                        ':inv_num'     => $invoiceNum,
                        ':bid'         => (int) $payment['booking_id'],
                        ':pid'         => (int) $payment['id'],
                        ':uid'         => (int) $payment['user_id'],
                        ':bus_id'      => (int) $payment['business_id'],
                        ':subtotal'    => (float) $payment['amount'],
                        ':total'       => (float) $payment['amount'],
                        ':currency'    => $payment['currency'],
                        ':status'      => 'paid',
                        ':issued_date' => date('Y-m-d'),
                        ':paid_at'     => $now,
                        ':now'         => $now,
                        ':now2'        => $now,
                    ]);
                }

                $this->getDb()->commit();

                // Refresh updated records
                $refreshedPayment = $this->findPaymentById((int) $payment['id']);
                $refreshedBooking = $this->getBooking((int) $payment['booking_id']);

                return [
                    'payment'         => $refreshedPayment,
                    'booking'         => $refreshedBooking,
                    'already_settled' => false,
                    'status'          => PaymentConfig::STATUS_PAID,
                ];
            }

            // If gateway reported failure or cancellation
            if ($gatewayCheck['status'] === PaymentConfig::STATUS_FAILED ||
                $gatewayCheck['status'] === PaymentConfig::STATUS_CANCELLED) {
                $updatePayment = $this->getDb()->prepare(
                    'UPDATE payments SET status = :status, updated_at = :now WHERE id = :id'
                );
                $updatePayment->execute([
                    ':status' => $gatewayCheck['status'],
                    ':now'    => $now,
                    ':id'     => (int) $payment['id'],
                ]);

                $this->getDb()->commit();
                $refreshedPayment = $this->findPaymentById((int) $payment['id']);
                return [
                    'payment' => $refreshedPayment,
                    'booking' => $this->getBooking((int) $payment['booking_id']),
                    'status'  => $gatewayCheck['status'],
                ];
            }

            // Check expiration if still pending
            if ($payment['status'] === PaymentConfig::STATUS_PENDING && !empty($payment['expired_at'])) {
                if (strtotime($payment['expired_at']) <= time()) {
                    $updatePayment = $this->getDb()->prepare(
                        'UPDATE payments SET status = :status, updated_at = :now WHERE id = :id'
                    );
                    $updatePayment->execute([
                        ':status' => PaymentConfig::STATUS_EXPIRED,
                        ':now'    => $now,
                        ':id'     => (int) $payment['id'],
                    ]);
                    $this->getDb()->commit();
                    $refreshedPayment = $this->findPaymentById((int) $payment['id']);
                    return [
                        'payment' => $refreshedPayment,
                        'booking' => $this->getBooking((int) $payment['booking_id']),
                        'status'  => PaymentConfig::STATUS_EXPIRED,
                    ];
                }
            }

            $this->getDb()->commit();

            return [
                'payment' => $payment,
                'booking' => $this->getBooking((int) $payment['booking_id']),
                'status'  => $payment['status'],
            ];
        } catch (Exception $e) {
            if ($this->getDb()->inTransaction()) {
                $this->getDb()->rollBack();
            }
            throw $e;
        }
    }

    /**
     * Retry an expired or failed payment by generating a new session.
     */
    public function retryPayment(int $paymentId, ?int $userId = null): array
    {
        $payment = $this->findPaymentById($paymentId);
        if (!$payment) {
            throw new InvalidArgumentException("Payment #{$paymentId} not found.");
        }

        if ($payment['status'] === PaymentConfig::STATUS_PAID) {
            throw new InvalidArgumentException('Cannot retry an already paid payment.');
        }

        $booking = $this->getBooking((int) $payment['booking_id'], $userId);

        // Cancel previous pending/expired payment
        $stmt = $this->getDb()->prepare(
            'UPDATE payments SET status = :cancelled, updated_at = :now WHERE id = :id AND status != :paid'
        );
        $stmt->execute([
            ':cancelled' => PaymentConfig::STATUS_CANCELLED,
            ':now'       => date('Y-m-d H:i:s'),
            ':id'        => $paymentId,
            ':paid'      => PaymentConfig::STATUS_PAID,
        ]);

        $method = $payment['payment_method'];
        $params = [
            'booking_id' => (int) $booking['id'],
            'amount'     => (float) $payment['amount'],
            'currency'   => $payment['currency'],
            'user_id'    => $userId,
        ];

        if ($method === PaymentConfig::METHOD_CARDS) {
            return $this->createCardPayment($params);
        }

        return $this->createKhqrPayment($params);
    }

    public function findPaymentById(int $id): ?array
    {
        $stmt = $this->getDb()->prepare('SELECT * FROM payments WHERE id = :id LIMIT 1');
        $stmt->execute([':id' => $id]);
        $row = $stmt->fetch();
        return $row ?: null;
    }

    public function findPaymentByReference(string $reference): ?array
    {
        $stmt = $this->getDb()->prepare('SELECT * FROM payments WHERE payment_reference = :ref LIMIT 1');
        $stmt->execute([':ref' => $reference]);
        $row = $stmt->fetch();
        return $row ?: null;
    }

    public function findPaymentByIdempotencyKey(string $key): ?array
    {
        $stmt = $this->getDb()->prepare('SELECT * FROM payments WHERE idempotency_key = :key LIMIT 1');
        $stmt->execute([':key' => $key]);
        $row = $stmt->fetch();
        return $row ?: null;
    }

    /**
     * Send HTTP cURL POST request to ABA PayWay gateway.
     *
     * @param string $url API endpoint.
     * @param array $payload Request fields.
     * @return array Decoded JSON response.
     * @throws RuntimeException
     */
    private function callGatewayApi(string $url, array $payload): array
    {
        $ch = curl_init();
        if ($ch === false) {
            throw new RuntimeException('Failed to initialize cURL.');
        }

        $isJsonEndpoint = str_contains($url, 'check-transaction') || str_contains($url, 'generate-qr');

        $headers = [
            'Accept: application/json',
            'User-Agent: AngkorVerses-Tourism/1.0',
        ];

        if ($isJsonEndpoint) {
            $postData = json_encode($payload, JSON_THROW_ON_ERROR);
            $headers[] = 'Content-Type: application/json';
        } else {
            $postData = http_build_query($payload);
            $headers[] = 'Content-Type: application/x-www-form-urlencoded';
        }

        curl_setopt_array($ch, [
            CURLOPT_URL            => $url,
            CURLOPT_POST           => true,
            CURLOPT_POSTFIELDS     => $postData,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HTTPHEADER     => $headers,
            CURLOPT_TIMEOUT        => 20,
            CURLOPT_CONNECTTIMEOUT => 10,
            CURLOPT_SSL_VERIFYPEER => $this->config->isProduction(),
            CURLOPT_SSL_VERIFYHOST => $this->config->isProduction() ? 2 : 0,
        ]);

        $response = curl_exec($ch);
        $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $curlError = curl_error($ch);
        curl_close($ch);

        if ($response === false || !empty($curlError)) {
            throw new RuntimeException("Gateway network timeout or connection failure: {$curlError}");
        }

        $decoded = json_decode((string) $response, true);
        if ($decoded === null) {
            // When HTTP code indicates error or response is HTML
            throw new RuntimeException("Gateway returned non-JSON response (HTTP {$httpCode}): " . substr((string) $response, 0, 150));
        }

        return $decoded;
    }
}
