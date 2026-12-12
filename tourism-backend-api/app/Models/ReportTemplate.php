<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ReportTemplate extends Model
{
    protected $fillable = [
        'user_id',
        'name',
        'description',
        'kind',
        'format',
        'params',
        'is_shared',
        'last_used_at',
    ];

    protected $casts = [
        'params' => 'array',
        'is_shared' => 'boolean',
        'last_used_at' => 'datetime',
    ];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
