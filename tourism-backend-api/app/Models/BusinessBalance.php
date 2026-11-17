<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class BusinessBalance extends Model
{
    use HasFactory;

    protected $table = 'business_balances';

    protected $fillable = [
        'business_id',
        'total_earnings',
        'total_commission_paid',
        'available_balance',
        'pending_balance',
        'total_withdrawn',
        'currency',
    ];

    protected function casts(): array
    {
        return [
            'business_id' => 'integer',
            'total_earnings' => 'float',
            'total_commission_paid' => 'float',
            'available_balance' => 'float',
            'pending_balance' => 'float',
            'total_withdrawn' => 'float',
            'created_at' => 'datetime',
            'updated_at' => 'datetime',
        ];
    }

    public function business(): BelongsTo
    {
        return $this->belongsTo(Business::class, 'business_id');
    }

    public static function getOrCreate(int $businessId, string $currency = 'USD'): self
    {
        return self::firstOrCreate(
            ['business_id' => $businessId],
            [
                'total_earnings' => 0.00,
                'total_commission_paid' => 0.00,
                'available_balance' => 0.00,
                'pending_balance' => 0.00,
                'total_withdrawn' => 0.00,
                'currency' => $currency,
            ]
        );
    }
}
