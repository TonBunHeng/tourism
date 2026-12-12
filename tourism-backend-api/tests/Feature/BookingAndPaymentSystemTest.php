<?php

namespace Tests\Feature;

use App\Models\AttractionTicket;
use App\Models\Booking;
use App\Models\BookingAssignment;
use App\Models\Business;
use App\Models\BusinessBalance;
use App\Models\BusinessMember;
use App\Models\Category;
use App\Models\CommissionSetting;
use App\Models\HotelRoom;
use App\Models\Payment;
use App\Models\Payout;
use App\Models\Refund;
use App\Models\RestaurantTable;
use App\Models\TransportVehicle;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class BookingAndPaymentSystemTest extends TestCase
{
    use RefreshDatabase;

    protected User $tourist;
    protected User $businessOwner;
    protected User $staffUser;
    protected User $admin;
    protected Business $business;

    protected function setUp(): void
    {
        parent::setUp();

        $this->tourist = User::create([
            'role' => User::ROLE_USER,
            'name' => 'John Tourist',
            'email' => 'john.tourist@example.com',
            'password_hash' => \Illuminate\Support\Facades\Hash::make('password123'),
            'status' => 'Active',
        ]);

        $this->businessOwner = User::create([
            'role' => User::ROLE_BUSINESS_OWNER,
            'name' => 'Sokha Owner',
            'email' => 'sokha.owner@example.com',
            'password_hash' => \Illuminate\Support\Facades\Hash::make('password123'),
            'status' => 'Active',
        ]);

        $this->staffUser = User::create([
            'role' => User::ROLE_USER,
            'name' => 'Chanthy Staff',
            'email' => 'chanthy.staff@example.com',
            'password_hash' => \Illuminate\Support\Facades\Hash::make('password123'),
            'status' => 'Active',
        ]);

        $this->admin = User::create([
            'role' => User::ROLE_SUPER_ADMIN,
            'name' => 'Ton Bunheng Admin',
            'email' => 'admin@tourism.gov.kh',
            'password_hash' => \Illuminate\Support\Facades\Hash::make('password123'),
            'status' => 'Active',
        ]);

        $category = Category::create([
            'name' => 'Accommodations & Resorts',
            'slug' => 'accommodations-resorts',
        ]);

        $this->business = Business::create([
            'owner_id' => $this->businessOwner->id,
            'category_id' => $category->id,
            'name' => 'Angkor Heritage Palace Hotel',
            'slug' => 'angkor-heritage-palace-hotel',
            'status' => 'active',
            'verification_status' => 'approved',
            'address' => 'Charles De Gaulle Avenue, Siem Reap',
        ]);

        BusinessBalance::getOrCreate($this->business->id);

        CommissionSetting::create([
            'name' => 'Platform Commission',
            'scope' => 'platform_default',
            'rate_percentage' => 10.00,
            'is_active' => true,
        ]);

        BusinessMember::create([
            'business_id' => $this->business->id,
            'user_id' => $this->staffUser->id,
            'role' => BusinessMember::ROLE_HOTEL_STAFF,
            'permissions' => ['manage_bookings', 'scan_tickets'],
            'is_active' => true,
        ]);
    }

    public function test_tourist_can_create_hotel_booking(): void
    {
        Sanctum::actingAs($this->tourist);

        $room = HotelRoom::create([
            'business_id' => $this->business->id,
            'name' => 'Royal Angkor Suite',
            'room_type' => 'suite',
            'capacity_guests' => 2,
            'price_per_night' => 120.00,
            'currency' => 'USD',
            'total_units' => 5,
            'available_units' => 5,
            'is_active' => true,
        ]);

        $response = $this->postJson('/api/travel/bookings', [
            'business_id' => $this->business->id,
            'booking_type' => 'hotel',
            'room_id' => $room->id,
            'check_in_date' => now()->addDays(5)->toDateString(),
            'check_out_date' => now()->addDays(8)->toDateString(), // 3 nights
            'number_of_guests' => 2,
            'unit_count' => 1,
            'customer_name' => 'John Tourist',
            'customer_email' => 'john.tourist@example.com',
            'customer_phone' => '+855 12 345 678',
        ]);

        $response->assertStatus(201);
        $this->assertDatabaseHas('bookings', [
            'business_id' => $this->business->id,
            'booking_type' => 'hotel',
            'total_price' => 360.00, // 120 * 3 nights
            'status' => Booking::STATUS_PENDING,
        ]);
    }

    public function test_tourist_can_create_restaurant_booking(): void
    {
        Sanctum::actingAs($this->tourist);

        $table = RestaurantTable::create([
            'business_id' => $this->business->id,
            'table_number' => 'VIP-1',
            'seating_capacity' => 4,
            'location_zone' => 'terrace',
            'requires_deposit' => true,
            'deposit_amount' => 25.00,
            'is_available' => true,
        ]);

        $response = $this->postJson('/api/travel/bookings', [
            'business_id' => $this->business->id,
            'booking_type' => 'restaurant',
            'table_id' => $table->id,
            'booking_date' => now()->addDays(2)->toDateString(),
            'booking_time' => '19:00',
            'number_of_guests' => 4,
            'special_requests' => 'Quiet candlelit table for anniversary celebration.',
        ]);

        $response->assertStatus(201);
        $this->assertDatabaseHas('bookings', [
            'business_id' => $this->business->id,
            'booking_type' => 'restaurant',
            'deposit_amount' => 25.00,
        ]);
    }

    public function test_payment_initiation_and_khqr_generation(): void
    {
        Sanctum::actingAs($this->tourist);

        $booking = Booking::create([
            'user_id' => $this->tourist->id,
            'business_id' => $this->business->id,
            'booking_type' => 'hotel',
            'customer_name' => 'John Tourist',
            'customer_email' => 'john.tourist@example.com',
            'booking_date' => now()->addDays(5)->toDateString(),
            'number_of_guests' => 2,
            'total_price' => 150.00,
            'remaining_balance' => 150.00,
            'currency' => 'USD',
            'status' => Booking::STATUS_AWAITING_PAYMENT,
        ]);

        $response = $this->postJson("/api/travel/bookings/{$booking->id}/payments", [
            'payment_method' => 'khqr',
            'amount' => 150.00,
        ]);

        $response->assertStatus(201);
        $response->assertJsonStructure([
            'success',
            'data' => [
                'payment' => ['id', 'payment_reference', 'amount', 'currency', 'status'],
                'gateway' => ['method', 'qr_string', 'merchant_name'],
            ],
        ]);

        $paymentId = $response->json('data.payment.id');
        $this->assertDatabaseHas('payments', [
            'id' => $paymentId,
            'amount' => 150.00,
            'status' => 'pending',
        ]);
    }

    public function test_payment_verification_settles_booking_and_credits_business_balance(): void
    {
        Sanctum::actingAs($this->tourist);

        $booking = Booking::create([
            'user_id' => $this->tourist->id,
            'business_id' => $this->business->id,
            'customer_name' => 'John Tourist',
            'customer_email' => 'john.tourist@example.com',
            'booking_date' => now()->addDays(5)->toDateString(),
            'number_of_guests' => 2,
            'total_price' => 100.00,
            'remaining_balance' => 100.00,
            'currency' => 'USD',
            'status' => Booking::STATUS_AWAITING_PAYMENT,
        ]);

        $payment = Payment::create([
            'booking_id' => $booking->id,
            'user_id' => $this->tourist->id,
            'business_id' => $this->business->id,
            'amount' => 100.00,
            'currency' => 'USD',
            'payment_method' => 'khqr',
            'status' => Payment::STATUS_PENDING,
        ]);

        $response = $this->postJson("/api/travel/payments/{$payment->id}/verify", [
            'provider_tx_id' => 'BAKONG-TX-888999',
        ]);

        $response->assertStatus(200);

        // Verify payment is paid
        $this->assertDatabaseHas('payments', [
            'id' => $payment->id,
            'status' => Payment::STATUS_PAID,
            'provider_tx_id' => 'BAKONG-TX-888999',
        ]);

        // Verify booking status transitioned to confirmed
        $this->assertDatabaseHas('bookings', [
            'id' => $booking->id,
            'payment_status' => Booking::PAYMENT_PAID,
            'status' => Booking::STATUS_CONFIRMED,
            'paid_amount' => 100.00,
            'remaining_balance' => 0.00,
        ]);

        // Verify invoice was created
        $this->assertDatabaseHas('invoices', [
            'booking_id' => $booking->id,
            'total_amount' => 100.00,
            'status' => 'paid',
        ]);

        // Verify Commission (10% on $100 = $10 commission, $90 net to business)
        $this->assertDatabaseHas('commission_transactions', [
            'booking_id' => $booking->id,
            'gross_amount' => 100.00,
            'commission_amount' => 10.00,
            'business_net_amount' => 90.00,
        ]);

        // Verify business balance was credited
        $balance = BusinessBalance::where('business_id', $this->business->id)->first();
        $this->assertEquals(90.00, $balance->available_balance);
        $this->assertEquals(10.00, $balance->total_commission_paid);
    }

    public function test_tickets_filter_lists_only_bookings_with_a_valid_voucher(): void
    {
        $make = fn (string $ref, string $status, string $payment) => Booking::create([
            'user_id' => $this->tourist->id,
            'business_id' => $this->business->id,
            'booking_reference' => $ref,
            'customer_name' => 'John Tourist',
            'customer_email' => 'john.tourist@example.com',
            'booking_date' => now()->toDateString(),
            'total_price' => 20.00,
            'payment_status' => $payment,
            'status' => $status,
        ]);
        $make('BK-CONFIRMED', Booking::STATUS_CONFIRMED, Booking::PAYMENT_UNPAID);
        $make('BK-COMPLETED-PAID', Booking::STATUS_COMPLETED, Booking::PAYMENT_PAID);
        $make('BK-PENDING', Booking::STATUS_PENDING, Booking::PAYMENT_UNPAID);
        $make('BK-CANCELLED-PAID', Booking::STATUS_CANCELLED, Booking::PAYMENT_PAID);

        Sanctum::actingAs($this->tourist);

        $refs = collect($this->getJson('/api/travel/bookings?tickets=1')
            ->assertOk()
            ->json('data.bookings'))
            ->pluck('booking_reference')
            ->sort()
            ->values()
            ->all();

        $this->assertSame(['BK-COMPLETED-PAID', 'BK-CONFIRMED'], $refs);
        $this->assertCount(4, $this->getJson('/api/travel/bookings')->json('data.bookings'));
    }

    public function test_staff_can_verify_qr_code_voucher(): void
    {
        $booking = Booking::create([
            'user_id' => $this->tourist->id,
            'business_id' => $this->business->id,
            'customer_name' => 'John Tourist',
            'customer_email' => 'john.tourist@example.com',
            'booking_date' => now()->toDateString(),
            'total_price' => 50.00,
            'paid_amount' => 50.00,
            'payment_status' => Booking::PAYMENT_PAID,
            'status' => Booking::STATUS_CONFIRMED,
            'operational_status' => Booking::OP_READY,
            'qr_code_token' => 'TEST-QR-TOKEN-12345',
        ]);

        Sanctum::actingAs($this->staffUser);

        $response = $this->postJson('/api/business/bookings/verify-qr', [
            'qr_code_token' => 'TEST-QR-TOKEN-12345',
        ]);

        $response->assertStatus(200);
        $response->assertJson(['success' => true]);

        $this->assertDatabaseHas('bookings', [
            'id' => $booking->id,
            'operational_status' => Booking::OP_CHECKED_IN,
            'qr_scanned_by' => $this->staffUser->id,
        ]);

        // Second scan must warn already scanned
        $secondScan = $this->postJson('/api/business/bookings/verify-qr', [
            'qr_code_token' => 'TEST-QR-TOKEN-12345',
        ]);
        $secondScan->assertStatus(400);
        $secondScan->assertJson(['success' => false]);
    }

    public function test_business_owner_can_assign_staff_to_booking(): void
    {
        Sanctum::actingAs($this->businessOwner);

        $booking = Booking::create([
            'user_id' => $this->tourist->id,
            'business_id' => $this->business->id,
            'customer_name' => 'John Tourist',
            'customer_email' => 'john.tourist@example.com',
            'booking_date' => now()->toDateString(),
            'status' => Booking::STATUS_CONFIRMED,
        ]);

        $response = $this->postJson("/api/business/bookings/{$booking->id}/assign", [
            'assigned_user_id' => $this->staffUser->id,
            'role' => 'hotel_staff',
            'notes' => 'Provide VIP welcome drink on arrival.',
        ]);

        $response->assertStatus(200);
        $this->assertDatabaseHas('booking_assignments', [
            'booking_id' => $booking->id,
            'assigned_user_id' => $this->staffUser->id,
            'role' => 'hotel_staff',
        ]);
    }

    public function test_tourist_can_request_refund_and_business_owner_can_approve(): void
    {
        $booking = Booking::create([
            'user_id' => $this->tourist->id,
            'business_id' => $this->business->id,
            'customer_name' => 'John Tourist',
            'customer_email' => 'john.tourist@example.com',
            'booking_date' => now()->addDays(5)->toDateString(), // > 48h = 100% refund
            'total_price' => 100.00,
            'paid_amount' => 100.00,
            'payment_status' => Booking::PAYMENT_PAID,
            'status' => Booking::STATUS_CONFIRMED,
        ]);

        $payment = Payment::create([
            'booking_id' => $booking->id,
            'user_id' => $this->tourist->id,
            'business_id' => $this->business->id,
            'amount' => 100.00,
            'status' => Payment::STATUS_PAID,
        ]);

        // Balance has $100 available
        $balance = BusinessBalance::getOrCreate($this->business->id);
        $balance->available_balance = 100.00;
        $balance->save();

        // 1. Tourist requests refund
        Sanctum::actingAs($this->tourist);
        $refundRes = $this->postJson("/api/travel/bookings/{$booking->id}/refund-request", [
            'reason' => 'Flight cancelled due to storm.',
        ]);
        $refundRes->assertStatus(200);

        $this->assertDatabaseHas('refunds', [
            'booking_id' => $booking->id,
            'net_refund_amount' => 100.00,
            'status' => 'pending',
        ]);

        // 2. Business Owner approves refund
        Sanctum::actingAs($this->businessOwner);
        $approveRes = $this->postJson("/api/business/bookings/{$booking->id}/refund-review", [
            'action' => 'approve',
        ]);
        $approveRes->assertStatus(200);

        $this->assertDatabaseHas('refunds', [
            'booking_id' => $booking->id,
            'status' => 'processed',
        ]);

        $this->assertDatabaseHas('bookings', [
            'id' => $booking->id,
            'status' => Booking::STATUS_REFUNDED,
            'payment_status' => Booking::PAYMENT_REFUNDED,
        ]);
    }

    public function test_business_can_request_payout_and_admin_approves(): void
    {
        $balance = BusinessBalance::getOrCreate($this->business->id);
        $balance->available_balance = 500.00;
        $balance->save();

        // 1. Business requests payout of $200
        Sanctum::actingAs($this->businessOwner);
        $payoutRes = $this->postJson('/api/business/payouts', [
            'business_id' => $this->business->id,
            'amount' => 200.00,
            'payout_method' => 'bakong',
            'account_name' => 'Angkor Heritage Hotel Corp',
            'account_number' => 'angkor_heritage@aba',
            'bank_name' => 'ABA Bank',
        ]);

        $payoutRes->assertStatus(201);
        $payoutId = $payoutRes->json('data.payout.id');

        $this->assertDatabaseHas('payouts', [
            'id' => $payoutId,
            'amount' => 200.00,
            'status' => 'pending',
        ]);

        // Balance should reflect $300 available, $200 pending
        $balance->refresh();
        $this->assertEquals(300.00, $balance->available_balance);
        $this->assertEquals(200.00, $balance->pending_balance);

        // 2. Admin approves payout
        Sanctum::actingAs($this->admin);
        $approveRes = $this->postJson("/api/admin/payouts/{$payoutId}/approve", [
            'settlement_reference' => 'ABA-WIRE-992211',
        ]);

        $approveRes->assertStatus(200);

        $this->assertDatabaseHas('payouts', [
            'id' => $payoutId,
            'status' => 'completed',
            'settlement_reference' => 'ABA-WIRE-992211',
        ]);

        $balance->refresh();
        $this->assertEquals(300.00, $balance->available_balance);
        $this->assertEquals(0.00, $balance->pending_balance);
        $this->assertEquals(200.00, $balance->total_withdrawn);
    }
}
