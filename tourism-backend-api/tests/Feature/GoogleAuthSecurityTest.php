<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Laravel\Socialite\Facades\Socialite;
use Laravel\Socialite\Two\User as SocialiteUser;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/**
 * Regression tests for Google sign-in account-takeover issues:
 *  - POST /api/travel/auth/google must never trust client-supplied identity.
 *  - The OAuth redirect flow must never deliver a login token to a third-party site.
 */
class GoogleAuthSecurityTest extends TestCase
{
    use RefreshDatabase;

    private const CLIENT_ID = 'test-client-id.apps.googleusercontent.com';

    protected function setUp(): void
    {
        parent::setUp();

        config([
            'services.google.client_id' => self::CLIENT_ID,
            'services.google.client_secret' => 'test-secret',
            'services.google.redirect' => 'http://localhost:8000/api/travel/auth/google/callback',
        ]);
    }

    private function makeOwner(): User
    {
        return User::create([
            'role' => User::ROLE_BUSINESS_OWNER,
            'name' => 'Victim Owner',
            'email' => 'owner.victim@example.com',
            'password_hash' => Hash::make('a-strong-password'),
            'status' => 'Active',
        ]);
    }

    private function fakeTokenInfo(array $overrides = []): void
    {
        Http::fake([
            'https://oauth2.googleapis.com/tokeninfo*' => Http::response(array_merge([
                'aud' => self::CLIENT_ID,
                'iss' => 'https://accounts.google.com',
                'sub' => 'google-sub-attacker',
                'email' => 'attacker@gmail.com',
                'email_verified' => 'true',
                'exp' => (string) (time() + 3600),
                'name' => 'Attacker',
            ], $overrides), 200),
        ]);
    }

    // ---- POST /api/travel/auth/google ------------------------------------------------------

    public function test_cannot_sign_in_with_only_an_email_address(): void
    {
        $this->makeOwner();
        Http::fake();

        $response = $this->postJson('/api/travel/auth/google', [
            'google_id' => 'anything',
            'email' => 'owner.victim@example.com',
        ]);

        $response->assertStatus(401);
        $this->assertNull($response->json('data.token'));
        Http::assertNothingSent();
    }

    public function test_client_supplied_email_is_ignored_when_a_valid_token_is_sent(): void
    {
        $victim = $this->makeOwner();
        $this->fakeTokenInfo(); // token really belongs to attacker@gmail.com

        $response = $this->postJson('/api/travel/auth/google', [
            'id_token' => 'attacker-real-token',
            'google_id' => 'anything',
            'email' => $victim->email,
        ]);

        $response->assertStatus(200)->assertJsonPath('data.user.email', 'attacker@gmail.com');
        $this->assertNotSame($victim->id, $response->json('data.user.id'));
    }

    public static function rejectedTokens(): array
    {
        return [
            'token issued for another app' => [['aud' => 'someone-elses-app.apps.googleusercontent.com']],
            'unverified email' => [['email_verified' => 'false']],
            'expired token' => [['exp' => (string) (time() - 60)]],
            'wrong issuer' => [['iss' => 'https://evil.example']],
        ];
    }

    #[DataProvider('rejectedTokens')]
    public function test_rejects_tokens_that_fail_verification(array $overrides): void
    {
        $this->fakeTokenInfo($overrides);

        $this->postJson('/api/travel/auth/google', ['id_token' => 'some-token'])->assertStatus(401);
        $this->assertDatabaseMissing('users', ['email' => 'attacker@gmail.com']);
    }

    // ---- OAuth redirect flow (both controllers) ---------------------------------------------

    public static function oauthEndpoints(): array
    {
        return [
            'api routes (TravelAuthController)' => ['/api/travel/auth/google/redirect', '/api/travel/auth/google/callback'],
            'web routes (TravelOAuthController)' => ['/auth/google/redirect', '/auth/google/callback'],
        ];
    }

    private function stateFromRedirect(string $location): array
    {
        parse_str((string) parse_url($location, PHP_URL_QUERY), $query);

        return json_decode(base64_decode($query['state'] ?? ''), true) ?: [];
    }

    private function fakeGoogleUser(): void
    {
        $googleUser = (new SocialiteUser())->setRaw([])->map([
            'id' => 'google-victim', 'email' => 'victim@example.com', 'name' => 'Victim', 'avatar' => null,
        ]);
        Socialite::shouldReceive('driver->stateless->user')->andReturn($googleUser);
    }

    #[DataProvider('oauthEndpoints')]
    public function test_redirect_ignores_third_party_frontend_url(string $redirectUrl, string $_callbackUrl): void
    {
        $response = $this->get($redirectUrl . '?frontend_url=' . urlencode('https://evil.example'));
        $state = $this->stateFromRedirect($response->headers->get('Location'));

        $this->assertStringNotContainsString('evil.example', $state['frontend_url'] ?? '');

        $viaReferer = $this->withHeader('Referer', 'https://evil.example/login')->get($redirectUrl);
        $this->assertStringNotContainsString('evil.example', $this->stateFromRedirect($viaReferer->headers->get('Location'))['frontend_url'] ?? '');
    }

    #[DataProvider('oauthEndpoints')]
    public function test_callback_never_sends_token_to_third_party_site(string $redirectUrl, string $callbackUrl): void
    {
        $this->fakeGoogleUser();
        $forgedState = base64_encode(json_encode(['frontend_url' => 'https://evil.example']));

        $location = $this->get($callbackUrl . '?code=x&state=' . urlencode($forgedState))->headers->get('Location');

        $this->assertStringNotContainsString('evil.example', $location);
        $this->assertStringContainsString('/auth/callback#token=', $location);
        $this->assertStringNotContainsString('?token=', $location);
    }

    #[DataProvider('oauthEndpoints')]
    public function test_callback_still_returns_to_our_lan_frontend(string $redirectUrl, string $callbackUrl): void
    {
        $this->fakeGoogleUser();
        $state = base64_encode(json_encode(['frontend_url' => 'http://192.168.1.20:5175']));

        $location = $this->get($callbackUrl . '?code=x&state=' . urlencode($state))->headers->get('Location');

        $this->assertStringStartsWith('http://192.168.1.20:5175/auth/callback#token=', $location);
    }
}
