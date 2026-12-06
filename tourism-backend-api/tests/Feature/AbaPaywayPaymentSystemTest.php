<?php

namespace Tests\Feature;

use Payment\PaymentConfig;
use Payment\PaymentService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

require_once __DIR__ . '/../../payment/config.php';
require_once __DIR__ . '/../../payment/PaymentService.php';
require_once __DIR__ . '/../../payment/PaymentController.php';

class AbaPaywayPaymentSystemTest extends TestCase
{
    use RefreshDatabase;
    protected PaymentConfig $config;
    protected PaymentService $service;

    protected function setUp(): void
    {
        parent::setUp();
        $this->config = PaymentConfig::getInstance();
        $this->service = new PaymentService($this->config);
    }

    /**
     * Test 1: Configuration restricts payment methods to ABA KHQR and Cards only.
     */
    public function test_payment_methods_restricted_to_khqr_and_cards(): void
    {
        $methods = $this->config->getSupportedMethods();
        $this->assertCount(2, $methods);
        $this->assertContains('abapay_khqr', $methods);
        $this->assertContains('cards', $methods);
        $this->assertNotContains('cash_on_arrival', $methods);
    }

    /**
     * Test 2: Public configuration NEVER exposes secret API keys or internal credentials.
     */
    public function test_public_config_never_leaks_api_key(): void
    {
        $publicConfig = $this->config->getPublicConfig();
        $this->assertArrayNotHasKey('api_key', $publicConfig);
        $this->assertArrayNotHasKey('db', $publicConfig);
        $this->assertArrayNotHasKey('password', $publicConfig);
        $this->assertArrayHasKey('merchant_id', $publicConfig);
        $this->assertArrayHasKey('supported_methods', $publicConfig);
    }

    /**
     * Test 3: Transaction ID compliant with ABA PayWay 20-character limit.
     */
    public function test_transaction_id_generation_constraints(): void
    {
        for ($i = 0; $i < 10; $i++) {
            $tranId = $this->service->generateTransactionId('AV');
            $this->assertLessThanOrEqual(20, strlen($tranId));
            $this->assertGreaterThanOrEqual(14, strlen($tranId));
            $this->assertMatchesRegularExpression('/^[A-Z0-9]+$/', $tranId);
            $this->assertStringStartsWith('AV', $tranId);
        }
    }

    /**
     * Test 4: Official ABA HMAC-SHA512 Base64 signature calculation.
     */
    public function test_hmac_sha512_hash_calculation(): void
    {
        $apiKey = 'test_secret_key_aba_12345';
        $fields = [
            'req_time'    => '20261119120000',
            'merchant_id' => 'ec000002',
            'tran_id'     => 'AV261119120000ABCD12',
        ];

        $b4hash = implode('', $fields);
        $expectedHash = base64_encode(hash_hmac('sha512', $b4hash, $apiKey, true));

        $actualHash = $this->service->generateHash($fields, $apiKey);
        $this->assertEquals($expectedHash, $actualHash);
        $this->assertNotEmpty($actualHash);
    }

    /**
     * Test 5: Currency amounts format correctly for USD and KHR.
     */
    public function test_currency_amount_formatting(): void
    {
        $usdFormatted = $this->service->formatAmount(15.5, 'USD');
        $this->assertEquals('15.50', $usdFormatted);

        $khrFormatted = $this->service->formatAmount(41000.8, 'KHR');
        $this->assertEquals('41001', $khrFormatted);
    }

    /**
     * Test 6: Root API configuration endpoint responds correctly.
     */
    public function test_api_payments_config_endpoint(): void
    {
        $response = $this->getJson('/api/payments/config');
        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'data' => [
                    'merchant_id' => 'ec000002',
                    'supported_methods' => ['abapay_khqr', 'cards'],
                ],
            ]);
    }

    /**
     * Test 7: Payment creation fails with invalid or unsupported method.
     */
    public function test_payment_creation_rejects_unsupported_methods(): void
    {
        \Laravel\Sanctum\Sanctum::actingAs(\App\Models\User::create([
            'role' => \App\Models\User::ROLE_USER,
            'name' => 'Payment Tester',
            'email' => 'payment.tester@example.com',
            'password_hash' => \Illuminate\Support\Facades\Hash::make('password123'),
            'status' => 'Active',
        ]));

        $response = $this->postJson('/api/payments/create', [
            'booking_id'     => 99999,
            'payment_method' => 'unsupported_cryptocurrency',
            'amount'         => 50.00,
        ]);

        $response->assertStatus(422)
            ->assertJson([
                'success' => false,
            ]);
    }
}
