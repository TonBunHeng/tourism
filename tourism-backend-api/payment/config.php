<?php
declare(strict_types=1);

namespace Payment;

use PDO;
use PDOException;
use RuntimeException;

/**
 * ABA PayWay Configuration and Environment Management.
 *
 * Responsibilities:
 * - Load environment variables safely from system environment or .env file.
 * - Manage Sandbox and Production endpoints and credentials.
 * - Provide secure access to Bank Gateway parameters without exposing secrets.
 * - Provide a robust singleton PDO connection to the MySQL database.
 */
class PaymentConfig
{
    private static ?self $instance = null;
    private array $config = [];
    private ?PDO $pdo = null;

    // Official ABA PayWay Gateway URLs
    public const SANDBOX_BASE_URL    = 'https://checkout-sandbox.payway.com.kh';
    public const PRODUCTION_BASE_URL = 'https://checkout.payway.com.kh';

    // Supported Payment Methods strictly restricted to ABA KHQR and Cards
    public const METHOD_KHQR        = 'abapay_khqr';
    public const METHOD_KHQR_ALIAS  = 'khqr';
    public const METHOD_CARDS       = 'cards';
    public const METHOD_CARDS_ALIAS = 'credit_card';

    // Supported Currencies
    public const CURRENCY_USD = 'USD';
    public const CURRENCY_KHR = 'KHR';

    // Payment Status Constants
    public const STATUS_PENDING    = 'pending';
    public const STATUS_PROCESSING = 'processing';
    public const STATUS_PAID       = 'paid';
    public const STATUS_FAILED     = 'failed';
    public const STATUS_EXPIRED    = 'expired';
    public const STATUS_CANCELLED  = 'cancelled';
    public const STATUS_REFUNDED   = 'refunded';

    private function __construct()
    {
        $this->loadEnvironment();
        $this->buildConfiguration();
    }

    public static function getInstance(): self
    {
        if (self::$instance === null) {
            self::$instance = new self();
        }
        return self::$instance;
    }

    /**
     * Safely load environment variables without external dependencies.
     */
    private function loadEnvironment(): void
    {
        $rootEnvPath = dirname(__DIR__) . '/.env';
        if (file_exists($rootEnvPath) && is_readable($rootEnvPath)) {
            $lines = file($rootEnvPath, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
            if ($lines !== false) {
                foreach ($lines as $line) {
                    $line = trim($line);
                    if ($line === '' || str_starts_with($line, '#')) {
                        continue;
                    }
                    if (str_contains($line, '=')) {
                        [$name, $value] = explode('=', $line, 2);
                        $name = trim($name);
                        $value = trim($value);

                        // Strip inline comments if not inside quotes
                        if (!str_starts_with($value, '"') && !str_starts_with($value, "'")) {
                            $value = preg_replace('/\s+#.*$/', '', $value);
                        }

                        // Remove surrounding quotes
                        $value = trim($value, "\"'");

                        if (!array_key_exists($name, $_SERVER) && !array_key_exists($name, $_ENV)) {
                            putenv("{$name}={$value}");
                            $_ENV[$name] = $value;
                            $_SERVER[$name] = $value;
                        }
                    }
                }
            }
        }
    }

    /**
     * Helper to read environment variables with fallback.
     */
    private function env(string $key, ?string $default = null): ?string
    {
        $val = $_ENV[$key] ?? $_SERVER[$key] ?? getenv($key);
        if ($val === false || $val === null || $val === '') {
            return $default;
        }
        return (string) $val;
    }

    /**
     * Build unified configuration.
     */
    private function buildConfiguration(): void
    {
        $environment = strtolower($this->env('ABA_PAYWAY_ENV', 'sandbox') ?: 'sandbox');
        $isProduction = ($environment === 'production' || $environment === 'live');

        $baseUrl = $isProduction ? self::PRODUCTION_BASE_URL : self::SANDBOX_BASE_URL;
        $customBaseUrl = $this->env('ABA_PAYWAY_BASE_URL');
        if (!empty($customBaseUrl)) {
            $baseUrl = rtrim($customBaseUrl, '/');
        }

        $appUrl = rtrim($this->env('APP_URL', 'http://localhost:8000') ?: 'http://localhost:8000', '/');
        $frontendUrl = rtrim($this->env('FRONTEND_URL', 'http://localhost:5175') ?: 'http://localhost:5175', '/');

        // Database Configuration
        $dbHost = $this->env('DB_HOST', '127.0.0.1') ?: '127.0.0.1';
        $dbPort = (int) ($this->env('DB_PORT', '3306') ?: '3306');
        $dbName = $this->env('DB_DATABASE', 'tourism_db') ?: 'tourism_db';
        $dbUser = $this->env('DB_USERNAME', 'root') ?: 'root';
        $dbPass = $this->env('DB_PASSWORD', '') ?: '';

        $this->config = [
            'environment'    => $environment,
            'is_production'  => $isProduction,
            // Sandbox-only demo mode: lets the authenticated owner settle a payment without a real
            // ABA confirmation. Off unless PAYMENT_ALLOW_SIMULATION=true, and never in production.
            'allow_simulation' => !$isProduction
                && filter_var($this->env('PAYMENT_ALLOW_SIMULATION', 'false'), FILTER_VALIDATE_BOOLEAN),
            'merchant_id'    => $this->env('ABA_PAYWAY_MERCHANT_ID', 'ec000002') ?: 'ec000002',
            'api_key'        => $this->env('ABA_PAYWAY_API_KEY', '') ?: '',
            'merchant_name'  => $this->env('ABA_PAYWAY_MERCHANT_NAME', 'AngkorVerses Official') ?: 'AngkorVerses Official',
            'merchant_city'  => $this->env('ABA_PAYWAY_MERCHANT_CITY', 'SIEM REAP') ?: 'SIEM REAP',
            'base_url'       => $baseUrl,
            'endpoints'      => [
                'purchase'          => $baseUrl . '/api/payment-gateway/v1/payments/purchase',
                'generate_qr'       => $baseUrl . '/api/payment-gateway/v1/payments/generate-qr',
                'check_transaction' => $baseUrl . '/api/payment-gateway/v1/payments/check-transaction-2',
                'close_transaction' => $baseUrl . '/api/payment-gateway/v1/payments/close-transaction',
            ],
            'callback_url'   => $this->env('ABA_PAYWAY_CALLBACK_URL', "{$appUrl}/payment/webhook.php"),
            'return_url'     => $this->env('ABA_PAYWAY_RETURN_URL', "{$frontendUrl}/payment/result"),
            'cancel_url'     => $this->env('ABA_PAYWAY_CANCEL_URL', "{$frontendUrl}/bookings"),
            'supported_methods' => [
                self::METHOD_KHQR,
                self::METHOD_CARDS,
            ],
            'supported_currencies' => [
                self::CURRENCY_USD,
                self::CURRENCY_KHR,
            ],
            'default_currency' => self::CURRENCY_USD,
            'qr_lifetime_minutes' => 15,
            'db' => [
                'host'     => $dbHost,
                'port'     => $dbPort,
                'database' => $dbName,
                'username' => $dbUser,
                'password' => $dbPass,
                'charset'  => 'utf8mb4',
            ],
        ];
    }

    public function isProduction(): bool
    {
        return (bool) $this->config['is_production'];
    }

    public function allowsSimulation(): bool
    {
        return (bool) ($this->config['allow_simulation'] ?? false);
    }

    public function getEnvironment(): string
    {
        return (string) $this->config['environment'];
    }

    public function getMerchantId(): string
    {
        return (string) $this->config['merchant_id'];
    }

    public function getApiKey(): string
    {
        return (string) $this->config['api_key'];
    }

    public function getMerchantName(): string
    {
        return (string) $this->config['merchant_name'];
    }

    public function getMerchantCity(): string
    {
        return (string) $this->config['merchant_city'];
    }

    public function getBaseUrl(): string
    {
        return (string) $this->config['base_url'];
    }

    public function getEndpoint(string $name): string
    {
        return $this->config['endpoints'][$name] ?? '';
    }

    public function getCallbackUrl(): string
    {
        return (string) $this->config['callback_url'];
    }

    public function getReturnUrl(): string
    {
        return (string) $this->config['return_url'];
    }

    public function getCancelUrl(): string
    {
        return (string) $this->config['cancel_url'];
    }

    public function getQrLifetimeMinutes(): int
    {
        return (int) $this->config['qr_lifetime_minutes'];
    }

    public function getSupportedMethods(): array
    {
        return $this->config['supported_methods'];
    }

    public function getSupportedCurrencies(): array
    {
        return $this->config['supported_currencies'];
    }

    /**
     * Get safe configuration array for client / API responses.
     * NEVER returns API Key or database credentials.
     */
    public function getPublicConfig(): array
    {
        return [
            'environment'          => $this->config['environment'],
            'merchant_id'          => $this->config['merchant_id'],
            'merchant_name'        => $this->config['merchant_name'],
            'supported_methods'    => $this->config['supported_methods'],
            'supported_currencies' => $this->config['supported_currencies'],
            'default_currency'     => $this->config['default_currency'],
            'qr_lifetime_minutes'  => $this->config['qr_lifetime_minutes'],
        ];
    }

    /**
     * Singleton PDO connection to MySQL database.
     */
    public function getDatabase(): PDO
    {
        if ($this->pdo !== null) {
            return $this->pdo;
        }

        // Seamless fallback to active database PDO when running inside framework / unit test suite
        if (class_exists('\Illuminate\Support\Facades\DB')) {
            try {
                $activePdo = \Illuminate\Support\Facades\DB::connection()->getPdo();
                if ($activePdo instanceof PDO) {
                    $this->pdo = $activePdo;
                    return $this->pdo;
                }
            } catch (\Throwable $t) {
                // Continue to native PDO setup
            }
        }

        $db = $this->config['db'];
        $host = $db['host'];
        $port = $db['port'];
        $dbname = $db['database'];
        $charset = $db['charset'];

        // Determine candidate hosts: if running outside docker or inside docker
        $candidateHosts = [$host];
        if ($host === '127.0.0.1' || $host === 'localhost') {
            $candidateHosts[] = 'mysql';
        } elseif ($host === 'mysql') {
            $candidateHosts[] = '127.0.0.1';
        }

        $lastException = null;

        foreach ($candidateHosts as $candidateHost) {
            // Determine candidate ports (inside docker port 3306, outside docker port 3307 or configured port)
            $ports = [$port];
            if ($candidateHost === '127.0.0.1' && !in_array(3307, $ports, true)) {
                $ports[] = 3307;
            }
            if (!in_array(3306, $ports, true)) {
                $ports[] = 3306;
            }

            foreach ($ports as $candidatePort) {
                $dsn = "mysql:host={$candidateHost};port={$candidatePort};dbname={$dbname};charset={$charset}";
                try {
                    $this->pdo = new PDO($dsn, $db['username'], $db['password'], [
                        PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
                        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                        PDO::ATTR_EMULATE_PREPARES   => false,
                        PDO::ATTR_TIMEOUT            => 5,
                    ]);
                    return $this->pdo;
                } catch (PDOException $e) {
                    $lastException = $e;
                }
            }
        }

        throw new RuntimeException("Database connection error: Unable to connect to MySQL database {$dbname}.");
    }
}
