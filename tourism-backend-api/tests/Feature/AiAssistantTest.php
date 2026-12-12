<?php

namespace Tests\Feature;

use App\Models\AiConversation;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class AiAssistantTest extends TestCase
{
    use RefreshDatabase;

    protected User $user;

    protected function setUp(): void
    {
        parent::setUp();

        $this->user = User::create([
            'name' => 'Sara Traveler',
            'email' => 'sara@example.com',
            'password_hash' => Hash::make('password123'),
            'role' => 'User',
            'status' => 'Active',
        ]);
    }

    public function test_ai_chat_persists_conversation_and_messages(): void
    {
        $response = $this->actingAs($this->user, 'sanctum')->postJson('/api/travel/ai/chat', [
            'message' => 'What is the best time to visit Angkor Wat for sunrise?',
            'province' => 'Siem Reap',
        ]);

        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
            ]);

        $this->assertDatabaseHas('ai_conversations', [
            'user_id' => $this->user->id,
            'province' => 'Siem Reap',
        ]);

        $conversation = AiConversation::where('user_id', $this->user->id)->first();
        $this->assertNotNull($conversation);
        $this->assertGreaterThanOrEqual(2, $conversation->messages()->count());
    }

    public function test_new_chat_gets_unguessable_session_id(): void
    {
        Http::fake(['*' => Http::response(['success' => true, 'data' => ['response' => 'ok']], 200)]);

        $response = $this->actingAs($this->user, 'sanctum')->postJson('/api/travel/ai/chat', [
            'message' => 'Hello there',
        ]);

        $response->assertStatus(200);
        $this->assertMatchesRegularExpression(
            '/^user_' . $this->user->id . '_[A-Za-z0-9]{32}$/',
            $response->json('data.session_id')
        );
    }

    public function test_legacy_predictable_session_id_is_rotated_and_keeps_history(): void
    {
        Http::fake(['*' => Http::response(['success' => true, 'data' => ['response' => 'ok']], 200)]);

        $legacyId = 'user_' . $this->user->id . '_20261201';
        $conversation = AiConversation::create([
            'session_id' => $legacyId,
            'user_id' => $this->user->id,
            'title' => 'Old chat',
        ]);
        $conversation->messages()->create(['role' => 'user', 'content' => 'earlier message']);

        $response = $this->actingAs($this->user, 'sanctum')->postJson('/api/travel/ai/chat', [
            'message' => 'Continue please',
            'session_id' => $legacyId,
        ]);

        $response->assertStatus(200);
        $newId = $response->json('data.session_id');
        $this->assertNotSame($legacyId, $newId);
        $this->assertMatchesRegularExpression('/^user_' . $this->user->id . '_[A-Za-z0-9]{32}$/', $newId);

        // Same conversation, renamed, with the old and new messages
        $conversation->refresh();
        $this->assertSame($newId, $conversation->session_id);
        $this->assertSame(3, $conversation->messages()->count());
        $this->assertDatabaseMissing('ai_conversations', ['session_id' => $legacyId]);

        // The AI service never receives the guessable ID
        Http::assertSent(fn ($request) => $request['session_id'] === $newId);
        Http::assertNotSent(fn ($request) => ($request['session_id'] ?? null) === $legacyId);
    }

    public function test_weather_and_currency_endpoints_respond_cleanly(): void
    {
        $weatherResponse = $this->getJson('/api/travel/weather?province=Siem%20Reap');
        $weatherResponse->assertStatus(200)
            ->assertJson(['success' => true]);

        $currencyResponse = $this->getJson('/api/travel/currency');
        $currencyResponse->assertStatus(200)
            ->assertJson(['success' => true]);

        $convertResponse = $this->postJson('/api/travel/currency/convert', [
            'amount' => 10,
            'from_currency' => 'USD',
            'to_currency' => 'KHR',
        ]);
        $convertResponse->assertStatus(200)
            ->assertJson(['success' => true]);
    }

    public function test_ai_status_reports_online_when_ai_service_is_healthy(): void
    {
        Http::fake(['*/api/health' => Http::response([
            'status' => 'healthy',
            'service' => 'Angkor Verse AI API',
            'gemini_available' => true,
        ], 200)]);

        $this->getJson('/api/travel/ai/status')
            ->assertOk()
            ->assertJsonPath('data.status', 'online')
            ->assertJsonPath('data.gemini_available', true);
    }

    public function test_ai_status_reports_offline_when_ai_service_is_unreachable(): void
    {
        Http::fake(function () {
            throw new \Illuminate\Http\Client\ConnectionException('Connection refused');
        });

        $this->getJson('/api/travel/ai/status')
            ->assertOk()
            ->assertJsonPath('data.status', 'offline')
            ->assertJsonPath('data.gemini_available', false);
    }
}
