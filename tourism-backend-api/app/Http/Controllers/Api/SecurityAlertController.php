<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\BlockedIp;
use App\Models\LoginAttempt;
use App\Models\SecurityAlert;
use App\Services\AuditLogger;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;

class SecurityAlertController extends Controller
{
    use ApiResponse;

    /**
     * Display a listing of security alerts for administrators.
     */
    public function index(Request $request): JsonResponse
    {
        $query = SecurityAlert::query()->orderBy('created_at', 'desc');

        if ($request->boolean('unread_only')) {
            $query->where('is_read', false);
        }

        if ($request->filled('status')) {
            if ($request->status === 'unread') {
                $query->where('is_read', false);
            } elseif ($request->status === 'read') {
                $query->where('is_read', true);
            }
        }

        if ($request->filled('type') && $request->type !== 'All') {
            $query->where('type', $request->type);
        }

        if ($request->filled('search')) {
            $search = $request->search;
            $query->where(function ($q) use ($search) {
                $q->where('email', 'like', "%{$search}%")
                  ->orWhere('ip_address', 'like', "%{$search}%")
                  ->orWhere('message', 'like', "%{$search}%");
            });
        }

        $totalCount = SecurityAlert::count();
        $unreadCount = SecurityAlert::where('is_read', false)->count();
        $highRiskCount = SecurityAlert::where('attempts', '>=', 6)->count();
        $totalLoginAttempts = LoginAttempt::count();
        $failedAttempts = LoginAttempt::where('success', false)->count();
        $blockedIpsCount = BlockedIp::where('is_active', true)->count();

        $alerts = $query->paginate($request->input('per_page', 50));

        // Get blocked IPs map
        $blockedIps = BlockedIp::where('is_active', true)->pluck('ip_address')->toArray();
        $blockedMap = array_flip($blockedIps);

        $items = collect($alerts->items())->map(function ($alert) use ($blockedMap) {
            $alertArray = $alert->toArray();
            $alertArray['is_ip_blocked'] = isset($blockedMap[$alert->ip_address]);
            return $alertArray;
        });

        return response()->json([
            'success' => true,
            'message' => 'Security alerts retrieved successfully.',
            'data' => $items,
            'pagination' => [
                'current_page' => $alerts->currentPage(),
                'last_page' => $alerts->lastPage(),
                'per_page' => $alerts->perPage(),
                'total' => $alerts->total(),
            ],
            'meta' => [
                'total_alerts' => $totalCount,
                'unread_count' => $unreadCount,
                'high_risk_count' => $highRiskCount,
                'total_login_attempts' => $totalLoginAttempts,
                'failed_attempts' => $failedAttempts,
                'blocked_ips_count' => $blockedIpsCount,
            ]
        ]);
    }

    /**
     * Mark a security alert as read.
     */
    public function markAsRead($id): JsonResponse
    {
        $alert = SecurityAlert::find($id);

        if (!$alert) {
            return $this->errorResponse('Security alert not found.', 404);
        }

        $alert->markAsRead();

        return $this->successResponse($alert, 'Security alert marked as read.');
    }

    /**
     * Mark all security alerts as read.
     */
    public function markAllRead(): JsonResponse
    {
        SecurityAlert::where('is_read', false)->update(['is_read' => true]);

        return $this->successResponse(null, 'All security alerts marked as read.');
    }

    /**
     * Delete a single security alert.
     */
    public function destroy($id): JsonResponse
    {
        $alert = SecurityAlert::find($id);

        if (!$alert) {
            return $this->errorResponse('Security alert not found.', 404);
        }

        $snapshot = $alert->only(['type', 'email', 'ip_address', 'attempts', 'message']);
        $alert->delete();

        AuditLogger::log(
            'security_alert_deleted',
            'SecurityAlert',
            (int) $id,
            "Deleted security alert #{$id} ({$snapshot['type']}, IP {$snapshot['ip_address']})",
            $snapshot,
            null
        );

        return response()->json([
            'success' => true,
            'message' => 'Security alert deleted successfully.',
            'meta' => [
                'total_alerts' => SecurityAlert::count(),
                'unread_count' => SecurityAlert::where('is_read', false)->count(),
                'high_risk_count' => SecurityAlert::where('attempts', '>=', 6)->count(),
                'total_login_attempts' => LoginAttempt::count(),
                'failed_attempts' => LoginAttempt::where('success', false)->count(),
                'blocked_ips_count' => BlockedIp::where('is_active', true)->count(),
            ]
        ]);
    }

    /**
     * Clear all security alerts.
     */
    public function clearAll(): JsonResponse
    {
        $count = SecurityAlert::count();
        SecurityAlert::query()->delete();

        AuditLogger::log(
            'security_alerts_bulk_deleted',
            'SecurityAlert',
            null,
            "Cleared all security alerts ({$count} removed)",
            ['count' => $count],
            null
        );

        return response()->json([
            'success' => true,
            'message' => 'All security alerts cleared successfully.',
            'meta' => [
                'total_alerts' => 0,
                'unread_count' => 0,
                'high_risk_count' => 0,
                'total_login_attempts' => LoginAttempt::count(),
                'failed_attempts' => LoginAttempt::where('success', false)->count(),
                'blocked_ips_count' => BlockedIp::where('is_active', true)->count(),
            ]
        ]);
    }

    /**
     * Block an IP Address.
     */
    public function blockIp(Request $request): JsonResponse
    {
        $request->validate([
            'ip_address' => 'required|string',
            'reason' => 'nullable|string',
        ]);

        $ip = trim($request->ip_address);
        $reason = $request->input('reason', 'Blocked due to brute-force threshold attack violation.');
        $adminId = $request->user() ? $request->user()->id : null;

        $blocked = BlockedIp::updateOrCreate(
            ['ip_address' => $ip],
            [
                'reason' => $reason,
                'blocked_by' => $adminId,
                'is_active' => true,
                'blocked_at' => now(),
            ]
        );

        AuditLogger::log(
            'ip_blocked',
            'BlockedIp',
            $blocked->id,
            "Blocked IP {$ip}",
            null,
            ['ip_address' => $ip, 'reason' => $reason]
        );

        return $this->successResponse($blocked, "IP address {$ip} has been blocked successfully.");
    }

    /**
     * Unblock an IP Address.
     */
    public function unblockIp(Request $request): JsonResponse
    {
        $request->validate([
            'ip_address' => 'required|string',
        ]);

        $ip = trim($request->ip_address);
        $existing = BlockedIp::where('ip_address', $ip)->first();
        BlockedIp::where('ip_address', $ip)->delete();

        if ($existing) {
            AuditLogger::log(
                'ip_unblocked',
                'BlockedIp',
                $existing->id,
                "Unblocked IP {$ip}",
                ['ip_address' => $ip, 'reason' => $existing->reason, 'blocked_by' => $existing->blocked_by],
                null
            );
        }

        return $this->successResponse(null, "IP address {$ip} has been unblocked.");
    }

    /**
     * List all currently blocked IPs.
     */
    public function blockedIps(): JsonResponse
    {
        $blocked = BlockedIp::orderBy('blocked_at', 'desc')->get();

        return $this->successResponse($blocked, 'Blocked IPs retrieved successfully.');
    }

    /**
     * Get login attempts history / audit logs.
     */
    public function loginAttempts(Request $request): JsonResponse
    {
        $query = LoginAttempt::query()->orderBy('attempted_at', 'desc');

        if ($request->filled('email')) {
            $query->where('email', 'like', "%{$request->email}%");
        }

        if ($request->filled('ip_address')) {
            $query->where('ip_address', 'like', "%{$request->ip_address}%");
        }

        if ($request->has('success')) {
            $query->where('success', $request->boolean('success'));
        }

        if ($request->filled('search')) {
            $search = $request->search;
            $query->where(function ($q) use ($search) {
                $q->where('email', 'like', "%{$search}%")
                  ->orWhere('ip_address', 'like', "%{$search}%")
                  ->orWhere('user_agent', 'like', "%{$search}%")
                  ->orWhere('failure_reason', 'like', "%{$search}%");
            });
        }

        $attempts = $query->paginate($request->input('per_page', 25));

        return response()->json([
            'success' => true,
            'message' => 'Login attempts retrieved successfully.',
            'data' => $attempts->items(),
            'pagination' => [
                'current_page' => $attempts->currentPage(),
                'last_page' => $attempts->lastPage(),
                'per_page' => $attempts->perPage(),
                'total' => $attempts->total(),
            ],
            'meta' => [
                'total_login_attempts' => LoginAttempt::count(),
                'failed_attempts' => LoginAttempt::where('success', false)->count(),
                'successful_attempts' => LoginAttempt::where('success', true)->count(),
            ]
        ]);
    }

    /**
     * Delete a single login attempt log.
     */
    public function destroyLoginAttempt($id): JsonResponse
    {
        $attempt = LoginAttempt::find($id);

        if (!$attempt) {
            return $this->errorResponse('Login attempt log not found.', 404);
        }

        $snapshot = $attempt->only(['email', 'ip_address', 'success', 'failure_reason']);
        $attempt->delete();

        AuditLogger::log(
            'login_attempt_deleted',
            'LoginAttempt',
            (int) $id,
            "Deleted login attempt record #{$id} ({$snapshot['email']}, IP {$snapshot['ip_address']})",
            $snapshot,
            null
        );

        return response()->json([
            'success' => true,
            'message' => 'Login attempt log deleted successfully.',
            'meta' => [
                'total_login_attempts' => LoginAttempt::count(),
                'failed_attempts' => LoginAttempt::where('success', false)->count(),
                'successful_attempts' => LoginAttempt::where('success', true)->count(),
            ]
        ]);
    }

    /**
     * Clear all login attempt logs.
     */
    public function clearLoginAttempts(): JsonResponse
    {
        $count = LoginAttempt::count();
        LoginAttempt::query()->delete();

        AuditLogger::log(
            'login_attempts_bulk_deleted',
            'LoginAttempt',
            null,
            "Cleared all login attempt records ({$count} removed)",
            ['count' => $count],
            null
        );

        return response()->json([
            'success' => true,
            'message' => 'All login attempt logs cleared successfully.',
            'meta' => [
                'total_login_attempts' => 0,
                'failed_attempts' => 0,
                'successful_attempts' => 0,
            ]
        ]);
    }

    /**
     * Export all security incident data for PDF / report export.
     */
    public function exportData(): JsonResponse
    {
        $alerts = SecurityAlert::orderBy('created_at', 'desc')->get();
        $blockedIps = BlockedIp::where('is_active', true)->get();
        $recentAttempts = LoginAttempt::orderBy('attempted_at', 'desc')->take(50)->get();

        return $this->successResponse([
            'generated_at' => now()->toIso8601String(),
            'total_alerts' => $alerts->count(),
            'unread_alerts' => $alerts->where('is_read', false)->count(),
            'high_risk_alerts' => $alerts->where('attempts', '>=', 6)->count(),
            'blocked_ips_count' => $blockedIps->count(),
            'alerts' => $alerts,
            'blocked_ips' => $blockedIps,
            'recent_attempts' => $recentAttempts,
        ], 'Security export data generated.');
    }

    /**
     * Comprehensive security analytics: traffic over time, top countries,
     * browser + version breakdown (flagging outdated/old attacker browsers),
     * top attackers, and full summary list.
     */
    public function analytics(Request $request): JsonResponse
    {
        $timeframe = strtolower((string) $request->input('timeframe', 'all'));
        $statusFilter = strtolower((string) $request->input('status', 'all'));

        $now = now();
        $startDate = match ($timeframe) {
            '24h', 'day', 'today' => $now->copy()->subHours(24),
            '7d', 'week' => $now->copy()->subDays(7),
            '30d', 'month' => $now->copy()->subDays(30),
            'year' => $now->copy()->startOfYear(),
            default => null,
        };

        $attemptsQuery = LoginAttempt::query()->orderBy('attempted_at', 'desc');
        $alertsQuery = SecurityAlert::query()->orderBy('created_at', 'desc');

        if ($startDate) {
            $attemptsQuery->where('attempted_at', '>=', $startDate);
            $alertsQuery->where('created_at', '>=', $startDate);
        }

        if ($statusFilter === 'failed') {
            $attemptsQuery->where('success', false);
        } elseif ($statusFilter === 'success') {
            $attemptsQuery->where('success', true);
        }

        $attempts = $attemptsQuery->get();
        $alerts = $alertsQuery->get();
        $blockedIps = BlockedIp::where('is_active', true)->pluck('ip_address')->toArray();
        $blockedMap = array_flip($blockedIps);

        if ($statusFilter === 'blocked') {
            $attempts = $attempts->filter(fn ($a) => isset($blockedMap[$a->ip_address]))->values();
            $alerts = $alerts->filter(fn ($a) => isset($blockedMap[$a->ip_address]))->values();
        } elseif ($statusFilter === 'unread') {
            $alerts = $alerts->where('is_read', false)->values();
        }

        // Resolve countries for unique IPs (cached for 24h, non-blocking fallback)
        $allIps = $attempts->pluck('ip_address')
            ->merge($alerts->pluck('ip_address'))
            ->filter(fn ($ip) => is_string($ip) && trim($ip) !== '')
            ->unique()
            ->values();

        $alertCountryHints = [];
        foreach ($alerts as $al) {
            $d = is_array($al->data) ? $al->data : [];
            if (!empty($al->ip_address) && !empty($d['country'])) {
                $alertCountryHints[$al->ip_address] = [
                    'country' => $d['country'],
                    'country_code' => $d['country_code'] ?? '',
                ];
            }
        }

        $ipGeoMap = $this->resolveCountriesForIps($allIps->all(), $alertCountryHints);

        // Build unified attempt records + supplement with alert-only records if no LoginAttempt matches
        $attemptRecords = $attempts->map(function ($a) use ($ipGeoMap, $blockedMap) {
            $ip = $a->ip_address ?: 'Unknown';
            $geo = $ipGeoMap[$ip] ?? ['country' => 'Unknown Region', 'country_code' => 'UN'];
            $ua = $this->parseUserAgent($a->user_agent);
            return [
                'email' => $a->email ?: 'unknown',
                'ip_address' => $ip,
                'country' => $geo['country'],
                'country_code' => $geo['country_code'],
                'user_agent' => $a->user_agent ?: '',
                'browser_label' => $ua['label'],
                'browser' => $ua['browser'],
                'version' => $ua['version'],
                'major_version' => $ua['major_version'],
                'is_outdated' => $ua['is_outdated'],
                'is_bot' => $ua['is_bot'],
                'risk_tag' => $ua['risk_tag'],
                'success' => (bool) $a->success,
                'failure_reason' => $a->failure_reason,
                'is_blocked' => isset($blockedMap[$ip]),
                'timestamp' => $a->attempted_at ?? $a->created_at,
            ];
        });

        // Traffic time-series buckets
        $trafficSeries = $this->buildTrafficSeries($attemptRecords, $alerts, $timeframe, $now);

        // Browser & version breakdown
        $browserMap = [];
        foreach ($attemptRecords as $rec) {
            $key = $rec['browser_label'];
            if (!isset($browserMap[$key])) {
                $browserMap[$key] = [
                    'name' => $key,
                    'browser' => $rec['browser'],
                    'version' => $rec['version'],
                    'major_version' => $rec['major_version'],
                    'is_outdated' => $rec['is_outdated'],
                    'is_bot' => $rec['is_bot'],
                    'risk_tag' => $rec['risk_tag'],
                    'attempts' => 0,
                    'failed_attempts' => 0,
                ];
            }
            $browserMap[$key]['attempts']++;
            if (!$rec['success']) {
                $browserMap[$key]['failed_attempts']++;
            }
        }

        // Also incorporate SecurityAlert user agents if login_attempts had fewer entries
        if ($attemptRecords->isEmpty() && $alerts->isNotEmpty()) {
            foreach ($alerts as $al) {
                $d = is_array($al->data) ? $al->data : [];
                $uaRaw = $d['user_agent'] ?? '';
                $ua = $this->parseUserAgent($uaRaw);
                $key = $ua['label'];
                $count = max(1, (int) $al->attempts);
                if (!isset($browserMap[$key])) {
                    $browserMap[$key] = [
                        'name' => $key,
                        'browser' => $ua['browser'],
                        'version' => $ua['version'],
                        'major_version' => $ua['major_version'],
                        'is_outdated' => $ua['is_outdated'],
                        'is_bot' => $ua['is_bot'],
                        'risk_tag' => $ua['risk_tag'],
                        'attempts' => 0,
                        'failed_attempts' => 0,
                    ];
                }
                $browserMap[$key]['attempts'] += $count;
                $browserMap[$key]['failed_attempts'] += $count;
            }
        }

        $totalBrowserAttempts = array_sum(array_column($browserMap, 'attempts'));
        $browserVersions = collect($browserMap)
            ->sortByDesc('attempts')
            ->values()
            ->map(function ($item) use ($totalBrowserAttempts) {
                $item['percentage'] = $totalBrowserAttempts > 0
                    ? round(($item['attempts'] / $totalBrowserAttempts) * 100, 1)
                    : 0;
                return $item;
            })
            ->all();

        // Top countries breakdown
        $countryMap = [];
        foreach ($attemptRecords as $rec) {
            $cName = $rec['country'];
            if (!isset($countryMap[$cName])) {
                $countryMap[$cName] = [
                    'country' => $cName,
                    'country_code' => $rec['country_code'],
                    'attempts' => 0,
                    'failed_attempts' => 0,
                    'successful_attempts' => 0,
                    'alerts_count' => 0,
                    'ips' => [],
                    'blocked_ips' => [],
                ];
            }
            $countryMap[$cName]['attempts']++;
            if ($rec['success']) {
                $countryMap[$cName]['successful_attempts']++;
            } else {
                $countryMap[$cName]['failed_attempts']++;
            }
            $countryMap[$cName]['ips'][$rec['ip_address']] = true;
            if ($rec['is_blocked']) {
                $countryMap[$cName]['blocked_ips'][$rec['ip_address']] = true;
            }
        }

        foreach ($alerts as $al) {
            $ip = $al->ip_address ?: 'Unknown';
            $geo = $ipGeoMap[$ip] ?? ['country' => 'Unknown Region', 'country_code' => 'UN'];
            $cName = $geo['country'];
            if (!isset($countryMap[$cName])) {
                $countryMap[$cName] = [
                    'country' => $cName,
                    'country_code' => $geo['country_code'],
                    'attempts' => 0,
                    'failed_attempts' => 0,
                    'successful_attempts' => 0,
                    'alerts_count' => 0,
                    'ips' => [],
                    'blocked_ips' => [],
                ];
            }
            $countryMap[$cName]['alerts_count']++;
            $countryMap[$cName]['ips'][$ip] = true;
            if (isset($blockedMap[$ip])) {
                $countryMap[$cName]['blocked_ips'][$ip] = true;
            }
        }

        $topCountries = collect($countryMap)
            ->map(fn ($c) => [
                'country' => $c['country'],
                'country_code' => $c['country_code'],
                'attempts' => $c['attempts'] > 0 ? $c['attempts'] : $c['alerts_count'],
                'failed_attempts' => $c['failed_attempts'],
                'successful_attempts' => $c['successful_attempts'],
                'alerts_count' => $c['alerts_count'],
                'unique_ips' => count($c['ips']),
                'blocked_ips' => count($c['blocked_ips']),
            ])
            ->sortByDesc('attempts')
            ->values()
            ->take(10)
            ->all();

        // Top Attackers / Traffic by Source IP
        $attackerMap = [];
        foreach ($attemptRecords as $rec) {
            $ip = $rec['ip_address'];
            if (!isset($attackerMap[$ip])) {
                $attackerMap[$ip] = [
                    'ip_address' => $ip,
                    'country' => $rec['country'],
                    'country_code' => $rec['country_code'],
                    'emails' => [],
                    'browsers' => [],
                    'is_outdated_browser' => false,
                    'is_bot' => false,
                    'total_attempts' => 0,
                    'failed_attempts' => 0,
                    'successful_attempts' => 0,
                    'alert_count' => 0,
                    'max_attempts_threshold' => 0,
                    'is_blocked' => $rec['is_blocked'],
                    'failure_reasons' => [],
                    'last_seen' => null,
                ];
            }
            $attackerMap[$ip]['total_attempts']++;
            if ($rec['success']) {
                $attackerMap[$ip]['successful_attempts']++;
            } else {
                $attackerMap[$ip]['failed_attempts']++;
            }
            $attackerMap[$ip]['emails'][$rec['email']] = ($attackerMap[$ip]['emails'][$rec['email']] ?? 0) + 1;
            $attackerMap[$ip]['browsers'][$rec['browser_label']] = ($attackerMap[$ip]['browsers'][$rec['browser_label']] ?? 0) + 1;
            if ($rec['is_outdated']) {
                $attackerMap[$ip]['is_outdated_browser'] = true;
            }
            if ($rec['is_bot']) {
                $attackerMap[$ip]['is_bot'] = true;
            }
            if ($rec['failure_reason']) {
                $attackerMap[$ip]['failure_reasons'][$rec['failure_reason']] = true;
            }
            $ts = $rec['timestamp'] ? Carbon::parse($rec['timestamp'])->toIso8601String() : null;
            if ($ts && (!$attackerMap[$ip]['last_seen'] || $ts > $attackerMap[$ip]['last_seen'])) {
                $attackerMap[$ip]['last_seen'] = $ts;
            }
        }

        foreach ($alerts as $al) {
            $ip = $al->ip_address ?: 'Unknown';
            $geo = $ipGeoMap[$ip] ?? ['country' => 'Unknown Region', 'country_code' => 'UN'];
            $d = is_array($al->data) ? $al->data : [];
            $ua = $this->parseUserAgent($d['user_agent'] ?? '');
            if (!isset($attackerMap[$ip])) {
                $attackerMap[$ip] = [
                    'ip_address' => $ip,
                    'country' => $geo['country'],
                    'country_code' => $geo['country_code'],
                    'emails' => [],
                    'browsers' => [$ua['label'] => 1],
                    'is_outdated_browser' => $ua['is_outdated'],
                    'is_bot' => $ua['is_bot'],
                    'total_attempts' => max(1, (int) $al->attempts),
                    'failed_attempts' => max(1, (int) $al->attempts),
                    'successful_attempts' => 0,
                    'alert_count' => 0,
                    'max_attempts_threshold' => (int) $al->attempts,
                    'is_blocked' => isset($blockedMap[$ip]),
                    'failure_reasons' => !empty($d['reason']) ? [$d['reason'] => true] : [],
                    'last_seen' => $al->created_at?->toIso8601String(),
                ];
            }
            $attackerMap[$ip]['alert_count']++;
            $attackerMap[$ip]['max_attempts_threshold'] = max($attackerMap[$ip]['max_attempts_threshold'], (int) $al->attempts);
            if ($al->email) {
                $attackerMap[$ip]['emails'][$al->email] = ($attackerMap[$ip]['emails'][$al->email] ?? 0) + 1;
            }
        }

        $topAttackers = collect($attackerMap)
            ->map(function ($item) {
                arsort($item['emails']);
                arsort($item['browsers']);
                $topBrowser = array_key_first($item['browsers']) ?: 'Unknown Client';
                $primaryEmail = array_key_first($item['emails']) ?: 'N/A';
                $riskLevel = $item['is_blocked']
                    ? 'Blocked'
                    : ($item['failed_attempts'] >= 6 || $item['max_attempts_threshold'] >= 6
                        ? 'Critical'
                        : ($item['is_outdated_browser'] || $item['is_bot'] || $item['failed_attempts'] >= 3
                            ? 'Medium'
                            : 'Low'));

                return [
                    'ip_address' => $item['ip_address'],
                    'country' => $item['country'],
                    'country_code' => $item['country_code'],
                    'primary_email' => $primaryEmail,
                    'target_emails' => array_keys($item['emails']),
                    'browser_label' => $topBrowser,
                    'browsers_used' => array_keys($item['browsers']),
                    'is_outdated_browser' => $item['is_outdated_browser'],
                    'is_bot' => $item['is_bot'],
                    'total_attempts' => $item['total_attempts'],
                    'failed_attempts' => $item['failed_attempts'],
                    'successful_attempts' => $item['successful_attempts'],
                    'alert_count' => $item['alert_count'],
                    'is_blocked' => $item['is_blocked'],
                    'risk_level' => $riskLevel,
                    'failure_reasons' => array_keys($item['failure_reasons']),
                    'last_seen' => $item['last_seen'],
                ];
            })
            ->sortByDesc('failed_attempts')
            ->values()
            ->all();

        // Top targeted accounts
        $emailMap = [];
        foreach ($attemptRecords as $rec) {
            $em = $rec['email'];
            if (!isset($emailMap[$em])) {
                $emailMap[$em] = [
                    'email' => $em,
                    'total_attempts' => 0,
                    'failed_attempts' => 0,
                    'ips' => [],
                    'last_seen' => null,
                ];
            }
            $emailMap[$em]['total_attempts']++;
            if (!$rec['success']) {
                $emailMap[$em]['failed_attempts']++;
            }
            $emailMap[$em]['ips'][$rec['ip_address']] = true;
            $ts = $rec['timestamp'] ? Carbon::parse($rec['timestamp'])->toIso8601String() : null;
            if ($ts && (!$emailMap[$em]['last_seen'] || $ts > $emailMap[$em]['last_seen'])) {
                $emailMap[$em]['last_seen'] = $ts;
            }
        }

        $topTargetedEmails = collect($emailMap)
            ->map(fn ($e) => [
                'email' => $e['email'],
                'total_attempts' => $e['total_attempts'],
                'failed_attempts' => $e['failed_attempts'],
                'unique_ips' => count($e['ips']),
                'last_seen' => $e['last_seen'],
            ])
            ->sortByDesc('failed_attempts')
            ->values()
            ->take(6)
            ->all();

        $totalAttemptsCount = $attemptRecords->count();
        $failedAttemptsCount = $attemptRecords->where('success', false)->count();
        $successAttemptsCount = $attemptRecords->where('success', true)->count();
        $outdatedAttemptsCount = $attemptRecords->filter(fn ($r) => $r['is_outdated'] || $r['is_bot'])->count();
        $outdatedPct = $totalAttemptsCount > 0 ? round(($outdatedAttemptsCount / $totalAttemptsCount) * 100, 1) : 0;

        $topOutdatedBrowser = collect($browserVersions)
            ->first(fn ($b) => $b['is_outdated'] || $b['is_bot']);

        return $this->successResponse([
            'overview' => [
                'total_attempts' => $totalAttemptsCount,
                'failed_attempts' => $failedAttemptsCount,
                'successful_attempts' => $successAttemptsCount,
                'total_alerts' => $alerts->count(),
                'unread_alerts' => $alerts->where('is_read', false)->count(),
                'high_risk_alerts' => $alerts->where('attempts', '>=', 6)->count(),
                'blocked_ips_count' => count($blockedIps),
                'unique_ips' => count($attackerMap),
                'outdated_browser_attempts' => $outdatedAttemptsCount,
                'outdated_browser_pct' => $outdatedPct,
            ],
            'traffic_series' => $trafficSeries,
            'top_countries' => $topCountries,
            'browser_versions' => $browserVersions,
            'top_attackers' => $topAttackers,
            'top_targeted_emails' => $topTargetedEmails,
            'summary_highlights' => [
                'top_country' => $topCountries[0] ?? null,
                'top_attacker' => $topAttackers[0] ?? null,
                'top_browser_version' => $browserVersions[0] ?? null,
                'top_outdated_browser' => $topOutdatedBrowser,
                'most_targeted_email' => $topTargetedEmails[0] ?? null,
            ],
        ], 'Security analytics retrieved successfully.');
    }

    /**
     * Resolve country names for IP addresses with 24h cache and safe offline fallback.
     */
    private function resolveCountriesForIps(array $ips, array $hints = []): array
    {
        $results = [];
        $toLookup = [];

        foreach ($ips as $ip) {
            if (isset($hints[$ip])) {
                $results[$ip] = $hints[$ip];
                continue;
            }

            if ($this->isPrivateOrLocalIp($ip)) {
                $results[$ip] = ['country' => 'Local Network', 'country_code' => 'LAN'];
                continue;
            }

            $cached = Cache::get("security_geoip:{$ip}");
            if (is_array($cached)) {
                $results[$ip] = $cached;
            } else {
                $toLookup[] = $ip;
            }
        }

        if (!empty($toLookup)) {
            $chunks = array_chunk(array_slice($toLookup, 0, 50), 25);
            foreach ($chunks as $chunk) {
                try {
                    $response = Http::timeout(2)->post('http://ip-api.com/batch?fields=query,status,country,countryCode', $chunk);
                    if ($response->successful() && is_array($response->json())) {
                        foreach ($response->json() as $row) {
                            $q = $row['query'] ?? null;
                            if ($q && ($row['status'] ?? '') === 'success') {
                                $geo = [
                                    'country' => $row['country'] ?: 'Unknown Region',
                                    'country_code' => $row['countryCode'] ?: 'UN',
                                ];
                                Cache::put("security_geoip:{$q}", $geo, now()->addHours(24));
                                $results[$q] = $geo;
                            }
                        }
                    }
                } catch (\Throwable) {
                    // Graceful offline fallback
                }
            }

            foreach ($toLookup as $ip) {
                if (!isset($results[$ip])) {
                    $results[$ip] = ['country' => 'Unknown Region', 'country_code' => 'UN'];
                }
            }
        }

        return $results;
    }

    private function isPrivateOrLocalIp(string $ip): bool
    {
        if (in_array($ip, ['127.0.0.1', '::1', 'localhost', 'Unknown'], true)) {
            return true;
        }
        return filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE) === false;
    }

    /**
     * Parse User-Agent string into Browser, Version, and Outdated/Bot risk status.
     */
    private function parseUserAgent(?string $ua): array
    {
        $ua = trim((string) $ua);
        if ($ua === '') {
            return [
                'browser' => 'Unknown',
                'version' => 'N/A',
                'major_version' => 0,
                'label' => 'Unknown Client',
                'is_outdated' => false,
                'is_bot' => false,
                'risk_tag' => 'Unknown',
            ];
        }

        // Automated / CLI / Security Scanners
        if (preg_match('/(curl|python-requests|python-urllib|wget|postmanruntime|go-http-client|axios|headlesschrome|sqlmap|nikto|nmap|scrapy|bot|crawler|spider)\/?([0-9]+(?:\.[0-9]+)?)?/i', $ua, $m)) {
            $tool = ucfirst(strtolower($m[1]));
            $ver = $m[2] ?? '';
            $major = $ver !== '' ? (int) explode('.', $ver)[0] : 0;
            $label = $ver !== '' ? "{$tool} {$ver}" : $tool;
            return [
                'browser' => $tool,
                'version' => $ver ?: 'Auto',
                'major_version' => $major,
                'label' => $label,
                'is_outdated' => true,
                'is_bot' => true,
                'risk_tag' => 'Automated / Script',
            ];
        }

        // Internet Explorer (always legacy/outdated)
        if (preg_match('/(?:MSIE\s+|Trident\/.*rv:)([0-9]+(?:\.[0-9]+)?)/i', $ua, $m)) {
            $ver = $m[1];
            $major = (int) explode('.', $ver)[0];
            return [
                'browser' => 'Internet Explorer',
                'version' => $ver,
                'major_version' => $major,
                'label' => "IE {$major}",
                'is_outdated' => true,
                'is_bot' => false,
                'risk_tag' => 'Legacy / Old Version',
            ];
        }

        // Microsoft Edge
        if (preg_match('/Edg(?:A|iOS)?\/([0-9]+(?:\.[0-9]+)?)/i', $ua, $m)) {
            $ver = $m[1];
            $major = (int) explode('.', $ver)[0];
            $isOld = $major > 0 && $major < 115;
            return [
                'browser' => 'Edge',
                'version' => $ver,
                'major_version' => $major,
                'label' => "Edge {$major}",
                'is_outdated' => $isOld,
                'is_bot' => false,
                'risk_tag' => $isOld ? 'Old Version' : 'Modern',
            ];
        }

        // Opera
        if (preg_match('/(?:OPR|Opera)\/([0-9]+(?:\.[0-9]+)?)/i', $ua, $m)) {
            $ver = $m[1];
            $major = (int) explode('.', $ver)[0];
            $isOld = $major > 0 && $major < 100;
            return [
                'browser' => 'Opera',
                'version' => $ver,
                'major_version' => $major,
                'label' => "Opera {$major}",
                'is_outdated' => $isOld,
                'is_bot' => false,
                'risk_tag' => $isOld ? 'Old Version' : 'Modern',
            ];
        }

        // Firefox
        if (preg_match('/Firefox\/([0-9]+(?:\.[0-9]+)?)/i', $ua, $m)) {
            $ver = $m[1];
            $major = (int) explode('.', $ver)[0];
            $isOld = $major > 0 && $major < 115;
            return [
                'browser' => 'Firefox',
                'version' => $ver,
                'major_version' => $major,
                'label' => "Firefox {$major}",
                'is_outdated' => $isOld,
                'is_bot' => false,
                'risk_tag' => $isOld ? 'Old Version' : 'Modern',
            ];
        }

        // Chrome (and Chromium)
        if (preg_match('/(?:Chrome|CriOS)\/([0-9]+(?:\.[0-9]+)?)/i', $ua, $m)) {
            $ver = $m[1];
            $major = (int) explode('.', $ver)[0];
            $isOld = $major > 0 && $major < 115;
            return [
                'browser' => 'Chrome',
                'version' => $ver,
                'major_version' => $major,
                'label' => "Chrome {$major}",
                'is_outdated' => $isOld,
                'is_bot' => false,
                'risk_tag' => $isOld ? 'Old Version' : 'Modern',
            ];
        }

        // Safari
        if (stripos($ua, 'Safari') !== false && preg_match('/Version\/([0-9]+(?:\.[0-9]+)?)/i', $ua, $m)) {
            $ver = $m[1];
            $major = (int) explode('.', $ver)[0];
            $isOld = $major > 0 && $major < 15;
            return [
                'browser' => 'Safari',
                'version' => $ver,
                'major_version' => $major,
                'label' => "Safari {$major}",
                'is_outdated' => $isOld,
                'is_bot' => false,
                'risk_tag' => $isOld ? 'Old Version' : 'Modern',
            ];
        }

        return [
            'browser' => 'Other',
            'version' => 'N/A',
            'major_version' => 0,
            'label' => 'Other Client',
            'is_outdated' => false,
            'is_bot' => false,
            'risk_tag' => 'Other',
        ];
    }

    /**
     * Build time-bucketed traffic series for login attempts & alerts.
     */
    private function buildTrafficSeries($attemptRecords, $alerts, string $timeframe, Carbon $now): array
    {
        $buckets = [];

        if ($timeframe === '24h' || $timeframe === 'day' || $timeframe === 'today') {
            for ($i = 23; $i >= 0; $i--) {
                $slot = $now->copy()->subHours($i);
                $key = $slot->format('Y-m-d H:00');
                $buckets[$key] = [
                    'label' => $slot->format('H:00'),
                    'attempts' => 0,
                    'failed' => 0,
                    'success' => 0,
                    'alerts' => 0,
                ];
            }
            $fmt = 'Y-m-d H:00';
        } elseif ($timeframe === '7d' || $timeframe === 'week') {
            for ($i = 6; $i >= 0; $i--) {
                $slot = $now->copy()->subDays($i);
                $key = $slot->format('Y-m-d');
                $buckets[$key] = [
                    'label' => $slot->format('D d'),
                    'attempts' => 0,
                    'failed' => 0,
                    'success' => 0,
                    'alerts' => 0,
                ];
            }
            $fmt = 'Y-m-d';
        } elseif ($timeframe === '30d' || $timeframe === 'month') {
            for ($i = 29; $i >= 0; $i--) {
                $slot = $now->copy()->subDays($i);
                $key = $slot->format('Y-m-d');
                $buckets[$key] = [
                    'label' => $slot->format('M d'),
                    'attempts' => 0,
                    'failed' => 0,
                    'success' => 0,
                    'alerts' => 0,
                ];
            }
            $fmt = 'Y-m-d';
        } else {
            $year = $now->year;
            for ($m = 1; $m <= 12; $m++) {
                $slot = Carbon::create($year, $m, 1);
                $key = $slot->format('Y-m');
                $buckets[$key] = [
                    'label' => $slot->format('M'),
                    'attempts' => 0,
                    'failed' => 0,
                    'success' => 0,
                    'alerts' => 0,
                ];
            }
            $fmt = 'Y-m';
        }

        foreach ($attemptRecords as $rec) {
            if (!$rec['timestamp']) continue;
            $key = Carbon::parse($rec['timestamp'])->format($fmt);
            if (isset($buckets[$key])) {
                $buckets[$key]['attempts']++;
                if ($rec['success']) {
                    $buckets[$key]['success']++;
                } else {
                    $buckets[$key]['failed']++;
                }
            }
        }

        foreach ($alerts as $al) {
            if (!$al->created_at) continue;
            $key = Carbon::parse($al->created_at)->format($fmt);
            if (isset($buckets[$key])) {
                $buckets[$key]['alerts']++;
            }
        }

        return array_values($buckets);
    }
}
