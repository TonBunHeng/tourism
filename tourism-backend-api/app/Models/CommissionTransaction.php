<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class CommissionTransaction extends Model
{
    use HasFactory;

    protected $table = 'commission_transactions';

    protected $fillable = [
        'booking_id',
        'payment_id',
        'business_id',
        'gross_amount',
        'commission_rate',
        'commission_amount',
        'business_net_amount',
        'currency',
        'status',
    ];

    protected function casts(): array
    {
        return [
            'booking_id' => 'integer',
            'payment_id' => 'integer',
            'business_id' => 'integer',
            'gross_amount' => 'float',
            'commission_rate' => 'float',
            'commission_amount' => 'float',
            'business_net_amount' => 'float',
            'created_at' => 'datetime',
            'updated_at' => 'datetime',
        ];
    }

    public function booking(): BelongsTo
    {
        return $this->belongsTo(Booking::class, 'booking_id');
    }

    public function payment(): BelongsTo
    {
        return $this->belongsTo(Payment::class, 'payment_id');
    }

    public function business(): BelongsTo
    {
        return $this->belongsTo(Business::class, 'business_id');
    }
}
