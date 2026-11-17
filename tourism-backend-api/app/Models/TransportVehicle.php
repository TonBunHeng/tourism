<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class TransportVehicle extends Model
{
    use HasFactory;

    protected $table = 'transport_vehicles';

    protected $fillable = [
        'business_id',
        'vehicle_type',
        'model_name',
        'license_plate',
        'max_passengers',
        'base_rate',
        'per_km_rate',
        'currency',
        'is_active',
    ];

    protected function casts(): array
    {
        return [
            'business_id' => 'integer',
            'max_passengers' => 'integer',
            'base_rate' => 'float',
            'per_km_rate' => 'float',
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
