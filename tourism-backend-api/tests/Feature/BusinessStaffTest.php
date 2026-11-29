<?php

namespace Tests\Feature;

use App\Models\Business;
use App\Models\BusinessMember;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class BusinessStaffTest extends TestCase
{
    use RefreshDatabase;

    protected User $ownerA;
    protected User $ownerB;
    protected Business $businessA;
    protected Business $businessB;

    protected function setUp(): void
    {
        parent::setUp();

        $this->ownerA = User::create([
            'name' => 'Owner Alice',
            'email' => 'alice.staff@test.com',
            'password_hash' => Hash::make('password123'),
            'role' => User::ROLE_BUSINESS_OWNER,
            'status' => 'Active',
        ]);

        $this->ownerB = User::create([
            'name' => 'Owner Bob',
            'email' => 'bob.staff@test.com',
            'password_hash' => Hash::make('password123'),
            'role' => User::ROLE_BUSINESS_OWNER,
            'status' => 'Active',
        ]);

        $this->businessA = Business::create([
            'owner_id' => $this->ownerA->id,
            'name' => 'Angkor Heritage Restaurant',
            'slug' => 'angkor-heritage-restaurant',
            'status' => 'active',
            'verification_status' => 'approved',
        ]);

        $this->businessB = Business::create([
            'owner_id' => $this->ownerB->id,
            'name' => 'Bob Bistro',
            'slug' => 'bob-bistro-staff',
            'status' => 'active',
            'verification_status' => 'approved',
        ]);
    }

    public function test_owner_can_add_staff_with_business_id_and_business_role(): void
    {
        Sanctum::actingAs($this->ownerA, ['*']);

        $res = $this->postJson('/api/business/staff', [
            'business_id' => $this->businessA->id,
            'name' => 'Bunheng',
            'email' => 'bunheng.staff@example.com',
            'phone' => '+855 12 345 678',
            'business_role' => 'tour_guide',
            'permissions' => ['check_in_guests', 'manage_bookings'],
        ]);

        $res->assertStatus(201)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.member.business_id', $this->businessA->id)
            ->assertJsonPath('data.member.name', 'Bunheng')
            ->assertJsonPath('data.member.email', 'bunheng.staff@example.com')
            ->assertJsonPath('data.member.role', BusinessMember::ROLE_TOUR_GUIDE)
            ->assertJsonPath('data.member.business_role', BusinessMember::ROLE_TOUR_GUIDE);
    }

    public function test_owner_can_add_staff_without_business_id_falling_back_to_owned_business(): void
    {
        Sanctum::actingAs($this->ownerA, ['*']);

        $res = $this->postJson('/api/business/staff', [
            'name' => 'Sokha',
            'email' => 'sokha@example.com',
            'business_role' => 'manager',
            'permissions' => ['check_in_guests'],
        ]);

        $res->assertStatus(201)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.member.business_id', $this->businessA->id)
            ->assertJsonPath('data.member.role', BusinessMember::ROLE_BUSINESS_MANAGER)
            ->assertJsonPath('data.member.business_role', BusinessMember::ROLE_BUSINESS_MANAGER);
    }

    public function test_adding_staff_with_nonexistent_business_id_returns_404(): void
    {
        Sanctum::actingAs($this->ownerA, ['*']);

        $res = $this->postJson('/api/business/staff', [
            'business_id' => 999999,
            'name' => 'Ghost Staff',
            'email' => 'ghost@example.com',
            'business_role' => 'tour_guide',
        ]);

        $res->assertStatus(404)
            ->assertJsonPath('message', 'Business not found.');
    }

    public function test_owner_cannot_add_staff_to_another_owners_business(): void
    {
        Sanctum::actingAs($this->ownerA, ['*']);

        $res = $this->postJson('/api/business/staff', [
            'business_id' => $this->businessB->id,
            'name' => 'Intruder',
            'email' => 'intruder@example.com',
            'business_role' => 'tour_guide',
        ]);

        $res->assertStatus(403);
    }

    public function test_owner_can_list_update_and_remove_staff(): void
    {
        Sanctum::actingAs($this->ownerA, ['*']);

        $createRes = $this->postJson('/api/business/staff', [
            'business_id' => $this->businessA->id,
            'name' => 'Dara',
            'email' => 'dara@example.com',
            'business_role' => 'driver',
            'permissions' => ['check_in_guests'],
        ]);

        $memberId = $createRes->json('data.member.id');

        $listRes = $this->getJson('/api/business/staff?business_id=' . $this->businessA->id);
        $listRes->assertStatus(200)
            ->assertJsonCount(1, 'data.members')
            ->assertJsonPath('data.members.0.business_role', BusinessMember::ROLE_DRIVER);

        $updateRes = $this->putJson("/api/business/staff/{$memberId}", [
            'business_role' => 'booking_manager',
            'permissions' => ['manage_bookings', 'assign_tasks'],
        ]);
        $updateRes->assertStatus(200)
            ->assertJsonPath('data.member.role', BusinessMember::ROLE_BOOKING_MANAGER)
            ->assertJsonPath('data.member.business_role', BusinessMember::ROLE_BOOKING_MANAGER);

        $deleteRes = $this->deleteJson("/api/business/staff/{$memberId}");
        $deleteRes->assertStatus(200);

        $this->assertDatabaseMissing('business_members', ['id' => $memberId]);
    }
}
