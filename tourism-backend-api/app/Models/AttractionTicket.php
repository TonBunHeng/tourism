<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AttractionTicket extends Model
{
    use HasFactory;

    protected $table = 'attraction_tickets';

    protected $fillable = [
        'business_id',
        'name',
        'ticket_type',
        'description',
        'price',
        'currency',
        'validity_days',
        'daily_limit',
        'is_active',
    ];

    protected function casts(): array
    {
        return [
            'business_id' => 'integer',
            'price' => 'float',
            'validity_days' => 'integer',
            'daily_limit' => 'integer',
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
