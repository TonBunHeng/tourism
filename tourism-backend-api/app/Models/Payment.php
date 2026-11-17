<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

class Payment extends Model
{
    use HasFactory;

    public const STATUS_PENDING = 'pending';
    public const STATUS_PROCESSING = 'processing';
    public const STATUS_PAID = 'paid';
    public const STATUS_PARTIALLY_PAID = 'partially_paid';
    public const STATUS_FAILED = 'failed';
    public const STATUS_EXPIRED = 'expired';
    public const STATUS_CANCELLED = 'cancelled';
    public const STATUS_REFUND_PENDING = 'refund_pending';
    public const STATUS_PARTIALLY_REFUNDED = 'partially_refunded';
    public const STATUS_REFUNDED = 'refunded';

    public const METHOD_KHQR = 'khqr';
    public const METHOD_ABA_PAYWAY = 'aba_payway';
    public const METHOD_ACLEDA = 'acleda';
    public const METHOD_CREDIT_CARD = 'credit_card';
    public const METHOD_BAKONG = 'bakong';
    public const METHOD_CASH = 'cash_on_arrival';

    protected $table = 'payments';

    protected $fillable = [
        'payment_reference',
        'booking_id',
        'user_id',
        'business_id',
        'amount',
        'currency',
        'payment_method',
        'payment_type',
        'status',
        'provider_tx_id',
        'provider_response',
        'idempotency_key',
        'paid_at',
        'expired_at',
    ];

    protected function casts(): array
    {
        return [
            'booking_id' => 'integer',
            'user_id' => 'integer',
            'business_id' => 'integer',
            'amount' => 'float',
            'provider_response' => 'array',
            'paid_at' => 'datetime',
            'expired_at' => 'datetime',
            'created_at' => 'datetime',
            'updated_at' => 'datetime',
        ];
    }

    protected static function boot()
    {
        parent::boot();

        static::creating(function (Payment $payment) {
            if (empty($payment->payment_reference)) {
                $payment->payment_reference = self::generateUniqueReference();
            }
        });
    }

    public static function generateUniqueReference(): string
    {
        $prefix = 'PAY-' . date('Ymd') . '-';
        do {
            $random = strtoupper(Str::random(6));
            $ref = $prefix . $random;
        } while (static::where('payment_reference', $ref)->exists());

        return $ref;
    }

    public function booking(): BelongsTo
    {
        return $this->belongsTo(Booking::class, 'booking_id');
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public function business(): BelongsTo
    {
        return $this->belongsTo(Business::class, 'business_id');
    }

    public function transactions(): HasMany
    {
        return $this->hasMany(PaymentTransaction::class, 'payment_id');
    }

    public function refunds(): HasMany
    {
        return $this->hasMany(Refund::class, 'payment_id');
    }

    public function isPaid(): bool
    {
        return $this->status === self::STATUS_PAID;
    }
}
