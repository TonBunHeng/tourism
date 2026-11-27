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
}
