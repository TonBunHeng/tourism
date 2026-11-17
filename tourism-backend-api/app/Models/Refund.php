<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Str;

class Refund extends Model
{
    use HasFactory;

    public const STATUS_PENDING = 'pending';
    public const STATUS_APPROVED = 'approved';
    public const STATUS_REJECTED = 'rejected';
    public const STATUS_PROCESSED = 'processed';
    public const STATUS_FAILED = 'failed';

    protected $table = 'refunds';

    protected $fillable = [
        'refund_reference',
        'booking_id',
        'payment_id',
        'requested_by',
        'amount',
        'cancellation_fee',
        'net_refund_amount',
        'currency',
        'reason',
        'status',
        'reviewed_by',
        'rejection_reason',
        'provider_refund_id',
        'reviewed_at',
        'processed_at',
    ];

    protected function casts(): array
    {
        return [
            'booking_id' => 'integer',
            'payment_id' => 'integer',
            'requested_by' => 'integer',
            'reviewed_by' => 'integer',
            'amount' => 'float',
            'cancellation_fee' => 'float',
            'net_refund_amount' => 'float',
            'reviewed_at' => 'datetime',
            'processed_at' => 'datetime',
            'created_at' => 'datetime',
            'updated_at' => 'datetime',
        ];
    }

    protected static function boot()
    {
        parent::boot();

        static::creating(function (Refund $refund) {
            if (empty($refund->refund_reference)) {
                $refund->refund_reference = self::generateRefundReference();
            }
        });
    }

    public static function generateRefundReference(): string
    {
        $prefix = 'REF-' . date('Ymd') . '-';
        do {
            $random = strtoupper(Str::random(5));
            $number = $prefix . $random;
        } while (static::where('refund_reference', $number)->exists());

        return $number;
    }

    public function booking(): BelongsTo
    {
        return $this->belongsTo(Booking::class, 'booking_id');
    }

    public function payment(): BelongsTo
    {
        return $this->belongsTo(Payment::class, 'payment_id');
    }

    public function requester(): BelongsTo
    {
        return $this->belongsTo(User::class, 'requested_by');
    }

    public function reviewer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reviewed_by');
    }
}
