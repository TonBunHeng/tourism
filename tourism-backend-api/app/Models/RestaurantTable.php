<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class RestaurantTable extends Model
{
    use HasFactory;

    protected $table = 'restaurant_tables';

    protected $fillable = [
        'business_id',
        'table_number',
        'seating_capacity',
        'location_zone',
        'requires_deposit',
        'deposit_amount',
        'is_available',
    ];

    protected function casts(): array
    {
        return [
            'business_id' => 'integer',
            'seating_capacity' => 'integer',
            'requires_deposit' => 'boolean',
            'deposit_amount' => 'float',
            'is_available' => 'boolean',
            'created_at' => 'datetime',
            'updated_at' => 'datetime',
        ];
    }

    public function business(): BelongsTo
    {
        return $this->belongsTo(Business::class, 'business_id');
    }
}
