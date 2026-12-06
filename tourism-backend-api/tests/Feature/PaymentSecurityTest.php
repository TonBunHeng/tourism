<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\Business;
use App\Models\BusinessBalance;
use App\Models\Category;
use App\Models\Payment;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/**
 * Regression tests for payment, upload and CORS hardening.
 *
 * phpunit.xml enables PAYMENT_ALLOW_SIMULATION, so these tests prove that even with the sandbox
 * demo mode switched on, only the authenticated owner can settle a payment.
 */
class PaymentSecurityTest extends TestCase
{
    use RefreshDatabase;

    protected User $tourist;
    protected User $otherTourist;
    protected Business $business;

    protected function setUp(): void
    {
        parent::setUp();

        // PaymentConfig is a process-wide singleton that caches the first PDO it sees. Each test
        // gets a fresh in-memory database, so drop the cached instance to bind to this test's DB.
        require_once base_path('payment/config.php');
        (new \ReflectionProperty(\Payment\PaymentConfig::class, 'instance'))->setValue(null, null);

        $this->tourist = $this->makeUser('tourist.owner@example.com', User::ROLE_USER);
        $this->otherTourist = $this->makeUser('tourist.other@example.com', User::ROLE_USER);
        $owner = $this->makeUser('biz.owner@example.com', User::ROLE_BUSINESS_OWNER);

        $category = Category::create(['name' => 'Hotels', 'slug' => 'hotels']);
        $this->business = Business::create([
            'owner_id' => $owner->id,
            'category_id' => $category->id,
            'name' => 'Test Hotel',
            'slug' => 'test-hotel',
            'status' => 'active',
            'verification_status' => 'approved',
            'address' => 'Siem Reap',
        ]);
        BusinessBalance::getOrCreate($this->business->id);
    }

    private function makeUser(string $email, string $role): User
    {
        return User::create([
            'role' => $role,
            'name' => $email,
            'email' => $email,
            'password_hash' => Hash::make('password123'),
            'status' => 'Active',
        ]);
    }

    private function makePendingPayment(): Payment
    {
        $booking = Booking::create([
            'user_id' => $this->tourist->id,
            'business_id' => $this->business->id,
            'customer_name' => 'Owner',
            'customer_email' => 'tourist.owner@example.com',
            'booking_date' => now()->addDays(5)->toDateString(),
            'number_of_guests' => 2,
            'total_price' => 100.00,
            'remaining_balance' => 100.00,
            'currency' => 'USD',
            'status' => Booking::STATUS_AWAITING_PAYMENT,
            'qr_code_token' => 'SECRET-TICKET-TOKEN',
        ]);

        return Payment::create([
            'booking_id' => $booking->id,
            'user_id' => $this->tourist->id,
            'business_id' => $this->business->id,
            'amount' => 100.00,
            'currency' => 'USD',
            'payment_method' => 'khqr',
            'status' => Payment::STATUS_PENDING,
        ]);
    }

    public static function webhookUrls(): array
    {
        return [
            'root webhook' => ['/api/payments/webhook'],
            'travel webhook' => ['/api/travel/payments/webhook'],
        ];
    }

    #[DataProvider('webhookUrls')]
    public function test_public_webhook_cannot_mark_payment_paid_with_fake_transaction_id(string $url): void
    {
        $payment = $this->makePendingPayment();

        $response = $this->postJson($url, ['tran_id' => $payment->id, 'provider_tx_id' => 'FAKE-TX']);

        $this->assertNotSame(Payment::STATUS_PAID, $payment->fresh()->status);
        $this->assertNotSame(Booking::PAYMENT_PAID, $payment->booking->fresh()->payment_status);
        $this->assertStringNotContainsString('SECRET-TICKET-TOKEN', $response->getContent());
    }

    public function test_anonymous_user_cannot_read_payment_or_ticket_token(): void
    {
        $payment = $this->makePendingPayment();

        foreach (["/api/payments/{$payment->id}", "/api/payments/{$payment->id}/status"] as $url) {
            $response = $this->getJson($url);
            $response->assertStatus(401);
            $this->assertStringNotContainsString('SECRET-TICKET-TOKEN', $response->getContent());
        }

        $this->postJson("/api/payments/{$payment->id}/retry")->assertStatus(401);
        $this->postJson('/api/payments/create', ['booking_id' => $payment->booking_id])->assertStatus(401);
    }

    public function test_other_user_cannot_read_retry_or_verify_someone_elses_payment(): void
    {
        $payment = $this->makePendingPayment();
        Sanctum::actingAs($this->otherTourist);

        $show = $this->getJson("/api/payments/{$payment->id}");
        $this->assertStringNotContainsString('SECRET-TICKET-TOKEN', $show->getContent());
        $this->assertFalse((bool) $show->json('success'));

        $this->assertFalse((bool) $this->postJson("/api/payments/{$payment->id}/retry")->json('success'));

        $this->postJson("/api/travel/payments/{$payment->id}/verify", ['provider_tx_id' => 'FAKE-TX']);
        $this->assertSame(Payment::STATUS_PENDING, $payment->fresh()->status);
    }

    public function test_owner_can_still_read_own_payment(): void
    {
        $payment = $this->makePendingPayment();
        Sanctum::actingAs($this->tourist);

        $this->getJson("/api/payments/{$payment->id}")
            ->assertStatus(200)
            ->assertJsonPath('data.booking.qr_code_token', 'SECRET-TICKET-TOKEN');
    }

    public function test_upload_rejects_executable_and_script_files(): void
    {
        Storage::fake('public');
        Sanctum::actingAs($this->makeUser('admin.upload@example.com', User::ROLE_SUPER_ADMIN));

        $php = UploadedFile::fake()->createWithContent('shell.php', '<?php echo "pwned"; ?>');
        $this->post('/api/upload', ['file' => $php], ['Accept' => 'application/json'])->assertStatus(422);

        $phpAsImage = 'data:image/php;base64,' . base64_encode('<?php echo "pwned"; ?>');
        $this->postJson('/api/upload', ['data_url' => $phpAsImage])->assertStatus(422);

        $svg = UploadedFile::fake()->createWithContent('x.svg', '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
        $this->post('/api/upload', ['file' => $svg], ['Accept' => 'application/json'])->assertStatus(422);

        $this->assertEmpty(Storage::disk('public')->allFiles());
    }

    public function test_upload_still_accepts_real_images(): void
    {
        Storage::fake('public');
        Sanctum::actingAs($this->makeUser('admin.upload2@example.com', User::ROLE_SUPER_ADMIN));

        $this->post('/api/upload', ['file' => UploadedFile::fake()->image('photo.jpg')], ['Accept' => 'application/json'])
            ->assertStatus(201);

        $png = 'data:image/png;base64,' . base64_encode(base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='));
        $this->postJson('/api/upload', ['data_url' => $png])->assertStatus(201);
    }

    public function test_cors_rejects_unknown_origins_but_allows_local_frontends(): void
    {
        $this->withHeaders(['Origin' => 'https://evil.example.com'])->getJson('/api/health')
            ->assertHeaderMissing('Access-Control-Allow-Origin');

        $this->withHeaders(['Origin' => 'http://localhost:5174'])->getJson('/api/health')
            ->assertHeader('Access-Control-Allow-Origin', 'http://localhost:5174');
    }
}
