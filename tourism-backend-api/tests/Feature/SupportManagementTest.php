<?php

namespace Tests\Feature;

use App\Models\SupportInquiry;
use App\Models\SupportItem;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class SupportManagementTest extends TestCase
{
    use RefreshDatabase;

    private function createUserWithRole(string $role, string $email): User
    {
        return User::create([
            'name' => ucfirst($role) . ' User',
            'email' => $email,
            'password_hash' => bcrypt('password'),
            'role' => $role,
            'status' => 'Active',
        ]);
    }

    public function test_public_travel_support_endpoint_returns_seeded_sections(): void
    {
        $res = $this->getJson('/api/travel/support');

        $res->assertStatus(200)
            ->assertJsonPath('success', true);

        $data = $res->json('data');
        $this->assertNotEmpty($data['about']);
        $this->assertNotEmpty($data['hotlines']);
        $this->assertNotEmpty($data['faqs']);
    }

    public function test_non_admin_cannot_access_admin_support_endpoints(): void
    {
        $this->getJson('/api/admin/support/items')->assertStatus(401);

        $traveler = $this->createUserWithRole(User::ROLE_USER, 'traveler@test.com');
        Sanctum::actingAs($traveler, ['*']);

        $this->getJson('/api/admin/support/items')->assertStatus(403);
        $this->postJson('/api/admin/support/items', [
            'type' => 'about',
            'title' => 'Unauthorized About',
            'category' => 'About Support',
            'content' => 'Blocked payload',
        ])->assertStatus(403);
    }

    public function test_admin_can_crud_help_center_about_faq_and_hotline_items(): void
    {
        $admin = $this->createUserWithRole(User::ROLE_ADMIN, 'admin@test.com');
        Sanctum::actingAs($admin, ['*']);

        // 1. List seeded items & verify initial summary counts
        $listRes = $this->getJson('/api/admin/support/items?type=about');
        $listRes->assertStatus(200)
            ->assertJsonPath('success', true);
        $this->assertGreaterThanOrEqual(3, count($listRes->json('data')));

        // 2. Create a new "About" Help Center item
        $createRes = $this->postJson('/api/support/items', [
            'type' => SupportItem::TYPE_ABOUT,
            'title' => 'Angkor Airport Shuttle Desk',
            'subtitle' => 'Siem Reap Angkor International Airport',
            'category' => 'Visitor Centers',
            'content' => 'Assistance counter inside the arrival hall helping travelers with SIM cards, passes, and verified transport.',
            'tag' => 'Airport Desk',
            'hours' => '06:00 - 23:00',
            'location' => 'SAI Terminal Arrivals',
            'sort_order' => 10,
            'is_active' => true,
        ]);

        $createRes->assertStatus(201)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.title', 'Angkor Airport Shuttle Desk');

        $createdId = $createRes->json('data.id');

        // Confirm it appears on public Help Center & Support API
        $publicRes = $this->getJson('/api/travel/support');
        $publicTitles = collect($publicRes->json('data.about'))->pluck('title')->all();
        $this->assertContains('Angkor Airport Shuttle Desk', $publicTitles);

        // 3. Update item (deactivate & rename)
        $updateRes = $this->putJson("/api/admin/support/items/{$createdId}", [
            'title' => 'Angkor Airport Shuttle & Visa Desk',
            'is_active' => false,
        ]);
        $updateRes->assertStatus(200)
            ->assertJsonPath('data.title', 'Angkor Airport Shuttle & Visa Desk')
            ->assertJsonPath('data.is_active', false);

        // Inactive items are hidden from public endpoint
        $publicResAfterHide = $this->getJson('/api/travel/support');
        $publicTitlesAfterHide = collect($publicResAfterHide->json('data.about'))->pluck('title')->all();
        $this->assertNotContains('Angkor Airport Shuttle & Visa Desk', $publicTitlesAfterHide);

        // 4. Delete item
        $deleteRes = $this->deleteJson("/api/admin/support/items/{$createdId}");
        $deleteRes->assertStatus(200)
            ->assertJsonPath('success', true);

        $this->assertDatabaseMissing('support_items', ['id' => $createdId]);
    }

    public function test_contact_submission_persists_inquiry_and_admin_can_resolve_and_delete(): void
    {
        $admin = $this->createUserWithRole(User::ROLE_ADMIN, 'admin2@test.com');

        // Traveler submits inquiry publicly
        $submitRes = $this->postJson('/api/travel/contact', [
            'name' => 'Sophea Sok',
            'email' => 'sophea@example.com',
            'phone' => '+855 12 333 444',
            'subject' => 'Group Tour Licensing Question',
            'message' => 'Can we hire an accredited Khmer-English guide for 12 guests?',
        ]);

        $submitRes->assertStatus(200)
            ->assertJsonPath('success', true);

        $ticketCode = $submitRes->json('data.ticket_code');
        $this->assertNotEmpty($ticketCode);
        $this->assertDatabaseHas('support_inquiries', [
            'ticket_code' => $ticketCode,
            'email' => 'sophea@example.com',
            'status' => SupportInquiry::STATUS_OPEN,
        ]);

        // Admin views, resolves, and deletes the inquiry
        Sanctum::actingAs($admin, ['*']);

        $inquiriesRes = $this->getJson('/api/admin/support/inquiries?status=open');
        $inquiriesRes->assertStatus(200);
        $inquiryId = $inquiriesRes->json('data.0.id');
        $this->assertNotNull($inquiryId);

        $resolveRes = $this->putJson("/api/admin/support/inquiries/{$inquiryId}", [
            'status' => SupportInquiry::STATUS_RESOLVED,
            'admin_notes' => 'Replied with accredited guide roster link.',
        ]);
        $resolveRes->assertStatus(200)
            ->assertJsonPath('data.status', SupportInquiry::STATUS_RESOLVED);

        $this->assertNotNull(SupportInquiry::find($inquiryId)->resolved_at);

        $deleteRes = $this->deleteJson("/api/admin/support/inquiries/{$inquiryId}");
        $deleteRes->assertStatus(200);
        $this->assertDatabaseMissing('support_inquiries', ['id' => $inquiryId]);
    }
}
