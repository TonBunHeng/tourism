<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Str;

class Payout extends Model
{
    use HasFactory;

    public const STATUS_PENDING = 'pending';
    public const STATUS_APPROVED = 'approved';
    public const STATUS_PROCESSING = 'processing';
    public const STATUS_COMPLETED = 'completed';
    public const STATUS_REJECTED = 'rejected';

    protected $table = 'payouts';

    protected $fillable = [
        'payout_reference',
        'business_id',
        'requested_by',
        'amount',
        'currency',
        'payout_method',
        'account_name',
        'account_number',
        'bank_name',
        'status',
        'approved_by',
        'settlement_reference',
        'notes',
        'rejection_reason',
        'approved_at',
        'processed_at',
    ];

    protected function casts(): array
    {
        return [
            'business_id' => 'integer',
            'requested_by' => 'integer',
            'approved_by' => 'integer',
            'amount' => 'float',
            'approved_at' => 'datetime',
            'processed_at' => 'datetime',
            'created_at' => 'datetime',
            'updated_at' => 'datetime',
        ];
    }

    protected static function boot()
    {
        parent::boot();

        static::creating(function (Payout $payout) {
            if (empty($payout->payout_reference)) {
                $payout->payout_reference = self::generatePayoutReference();
            }
        });
    }

    public static function generatePayoutReference(): string
    {
        $prefix = 'PO-' . date('Ymd') . '-';
        do {
            $random = strtoupper(Str::random(5));
            $number = $prefix . $random;
        } while (static::where('payout_reference', $number)->exists());

        return $number;
    }

    public function business(): BelongsTo
    {
        return $this->belongsTo(Business::class, 'business_id');
    }

    public function requester(): BelongsTo
    {
        return $this->belongsTo(User::class, 'requested_by');
    }

    public function approver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'approved_by');
    }
}
