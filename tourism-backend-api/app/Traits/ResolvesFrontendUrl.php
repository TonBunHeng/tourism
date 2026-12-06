<?php

namespace App\Traits;

use Illuminate\Http\Request;

trait ResolvesFrontendUrl
{
    /**
     * Resolve the tourist frontend origin dynamically across localhost, private Wi-Fi IPs, or public domains.
     */
    protected function resolveFrontendUrl(Request $request): string
    {
        $configured = rtrim((string) env('FRONTEND_URL', 'http://localhost:5175'), '/');
        $configuredHost = parse_url($configured, PHP_URL_HOST);

        $requestHost = $request->getHost();
        if ($requestHost && !in_array($requestHost, ['localhost', '127.0.0.1'], true)) {
            if (!$configuredHost || in_array($configuredHost, ['localhost', '127.0.0.1'], true)) {
                $scheme = $request->getScheme();
                $port = $request->getPort();
                // Unified reverse proxy entrypoints (standard HTTP 80, HTTPS 443, internal tunnel 8080)
                if ($port === 80 || $port === 443 || $port === 8080 || $port === null) {
                    return "{$scheme}://{$requestHost}";
                }
                // Direct backend dev port (8000) maps to dedicated dev travel port (5175)
                return "{$scheme}://{$requestHost}:5175";
            }
        }

        return $configured ?: 'http://localhost:5175';
    }

    /**
     * Whether a URL belongs to one of our own frontends: FRONTEND_URL, or an origin allowed by
     * config/cors.php (explicit list, CORS_ALLOWED_ORIGINS, localhost / private LAN patterns).
     */
    protected function isAllowedFrontendUrl(?string $url): bool
    {
        if (!$url || !filter_var($url, FILTER_VALIDATE_URL)) {
            return false;
        }

        $parts = parse_url($url);
        $scheme = strtolower($parts['scheme'] ?? '');
        if (!in_array($scheme, ['http', 'https'], true) || empty($parts['host']) || isset($parts['user']) || isset($parts['pass'])) {
            return false;
        }

        $origin = $scheme . '://' . strtolower($parts['host']) . (isset($parts['port']) ? ':' . $parts['port'] : '');

        $allowedOrigins = array_map(
            fn ($o) => rtrim(strtolower((string) $o), '/'),
            array_merge((array) config('cors.allowed_origins', []), [env('FRONTEND_URL', 'http://localhost:5175')])
        );
        if (in_array($origin, $allowedOrigins, true)) {
            return true;
        }

        foreach ((array) config('cors.allowed_origins_patterns', []) as $pattern) {
            if (@preg_match($pattern, $origin) === 1) {
                return true;
            }
        }

        return false;
    }

    /**
     * Pick where to send the browser after OAuth. A caller-supplied URL (query, Referer or OAuth
     * state) is used only if it is one of our own frontends, so login tokens can never be
     * delivered to a third-party site.
     */
    protected function safeFrontendUrl(Request $request, ?string $candidate = null): string
    {
        $candidate = $candidate ? rtrim($candidate, '/') : null;
        if ($candidate && $this->isAllowedFrontendUrl($candidate)) {
            return $candidate;
        }

        $resolved = $this->resolveFrontendUrl($request);
        if ($this->isAllowedFrontendUrl($resolved)) {
            return $resolved;
        }

        return rtrim((string) env('FRONTEND_URL', 'http://localhost:5175'), '/') ?: 'http://localhost:5175';
    }

    /**
     * Read the frontend URL we stored in the OAuth state parameter (if any).
     */
    protected function frontendUrlFromState(?string $state): ?string
    {
        if (!$state) {
            return null;
        }

        $decoded = json_decode((string) base64_decode($state, true), true);

        return is_array($decoded) && is_string($decoded['frontend_url'] ?? null) ? $decoded['frontend_url'] : null;
    }
}
