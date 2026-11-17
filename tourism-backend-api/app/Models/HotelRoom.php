<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class HotelRoom extends Model
{
    use HasFactory;

    protected $table = 'hotel_rooms';

    protected $fillable = [
        'business_id',
        'name',
        'room_type',
        'description',
        'capacity_guests',
        'price_per_night',
        'currency',
        'total_units',
        'available_units',
        'amenities',
        'images',
        'is_active',
    ];

    protected function casts(): array
    {
        return [
            'business_id' => 'integer',
            'capacity_guests' => 'integer',
            'price_per_night' => 'float',
            'total_units' => 'integer',
            'available_units' => 'integer',
            'amenities' => 'array',
            'images' => 'array',
            'is_active' => 'boolean',
            'created_at' => 'datetime',
            'updated_at' => 'datetime',
        ];
    }

    public function business(): BelongsTo
    {
        return $this->belongsTo(Business::class, 'business_id');
    }
}
