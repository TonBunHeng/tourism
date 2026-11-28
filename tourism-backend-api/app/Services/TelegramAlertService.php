<?php

namespace App\Services;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class TelegramAlertService
{
    private const API_BASE = 'https://api.telegram.org';
    private const CHAT_ID_CACHE_KEY = 'telegram_resolved_chat_id';

    public function isConfigured(): bool
    {
        return (bool) config('services.telegram.enabled', false)
            && !empty(config('services.telegram.bot_token'));
    }

    /**
     * Send a formatted security alert to the configured Telegram chat.
     */
    public function sendSecurityAlert(string $eventType, array $context = []): bool
    {
        if (!$this->isConfigured()) {
            return false;
        }

        // Prevent alert flooding when an attacker spams an already locked/blocked endpoint
        if (!empty($context['throttle_key'])) {
            $cooldownSeconds = (int) ($context['throttle_seconds'] ?? 300);
            if (!Cache::add('tg_alert_cd:' . $context['throttle_key'], true, $cooldownSeconds)) {
                return false;
            }
        }

        $botToken = (string) config('services.telegram.bot_token');
        $timeout = max(1, (int) config('services.telegram.timeout', 3));

        try {
            $chatId = $this->resolveChatId($botToken, $timeout);
            if (!$chatId) {
                Log::warning('Telegram alert skipped: TELEGRAM_CHAT_ID is not configured and no bot updates were found.');
                return false;
            }

            $message = $this->formatMessage($eventType, $context);

            $response = Http::timeout($timeout)
                ->connectTimeout(2)
                ->post(self::API_BASE . "/bot{$botToken}/sendMessage", [
                    'chat_id' => $chatId,
                    'text' => $message,
                    'parse_mode' => 'HTML',
                    'disable_web_page_preview' => true,
                ]);

            if (!$response->successful()) {
                Log::warning('Telegram sendMessage failed', [
                    'status' => $response->status(),
                    'body' => $response->body(),
                ]);
                return false;
            }

            return true;
        } catch (\Throwable $e) {
            Log::warning('Telegram alert exception: ' . $e->getMessage());
            return false;
        }
    }

    private function resolveChatId(string $botToken, int $timeout): ?string
    {
        $configuredChatId = trim((string) config('services.telegram.chat_id', ''));
        if ($configuredChatId !== '') {
            return $configuredChatId;
        }

        $cachedChatId = Cache::get(self::CHAT_ID_CACHE_KEY);
        if (!empty($cachedChatId)) {
            return (string) $cachedChatId;
        }

        $response = Http::timeout($timeout)
            ->connectTimeout(2)
            ->get(self::API_BASE . "/bot{$botToken}/getUpdates", [
                'limit' => 20,
            ]);

        if (!$response->successful()) {
            return null;
        }

        $updates = $response->json('result', []);
        if (!is_array($updates) || empty($updates)) {
            return null;
        }

        foreach (array_reverse($updates) as $update) {
            $chatId = $update['message']['chat']['id']
                ?? $update['edited_message']['chat']['id']
                ?? $update['channel_post']['chat']['id']
                ?? $update['my_chat_member']['chat']['id']
                ?? null;

            if ($chatId !== null && $chatId !== '') {
                $resolved = (string) $chatId;
                Cache::put(self::CHAT_ID_CACHE_KEY, $resolved, 86400);
                return $resolved;
            }
        }

        return null;
    }

    private function formatMessage(string $eventType, array $context): string
    {
        $appName = $this->escape((string) config('app.name', 'AngkorVerses'));
        $email = $this->escape((string) ($context['email'] ?? 'N/A'));
        $ip = $this->escape((string) ($context['ip'] ?? 'Unknown'));
        $reason = $this->escape((string) ($context['reason'] ?? 'Suspicious login activity'));
        $portal = $this->escape((string) ($context['portal'] ?? 'Admin Portal'));
        $attempts = $context['attempts'] ?? null;
        $maxAttempts = $context['max_attempts'] ?? null;
        $userAgent = (string) ($context['user_agent'] ?? 'Unknown');
        if (strlen($userAgent) > 120) {
            $userAgent = substr($userAgent, 0, 117) . '...';
        }
        $userAgent = $this->escape($userAgent);
        $time = $this->escape(now()->toDateTimeString());

        $title = match ($eventType) {
            'login_locked' => "🔒 <b>{$appName} — Login Page Locked</b>",
            'blocked_ip' => "🚫 <b>{$appName} — Blocked IP Attempt</b>",
            'unauthorized_role' => "⛔ <b>{$appName} — Unauthorized Role Attempt</b>",
            'inactive_account' => "⚠️ <b>{$appName} — Inactive Account Attempt</b>",
            default => "🚨 <b>{$appName} — Failed Login Attempt</b>",
        };

        $lines = [
            $title,
            '',
            "<b>Portal:</b> {$portal}",
            "<b>Email:</b> <code>{$email}</code>",
            "<b>IP Address:</b> <code>{$ip}</code>",
            "<b>Reason:</b> {$reason}",
        ];

        if ($attempts !== null) {
            $attemptLine = $maxAttempts !== null
                ? "{$attempts} / {$maxAttempts}"
                : (string) $attempts;
            $lines[] = "<b>Attempts:</b> " . $this->escape($attemptLine);
        }

        if (!empty($context['locked_now'])) {
            $lines[] = "<b>Action:</b> Login page hidden for this IP";
        }

        $lines[] = "<b>Device:</b> {$userAgent}";
        $lines[] = "<b>Time:</b> {$time}";

        return implode("\n", $lines);
    }

    private function escape(string $value): string
    {
        return htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    }
}
