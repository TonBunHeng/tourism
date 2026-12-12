<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ReportExport extends Model
{
    /** Days a generated file is kept before reports:prune-exports deletes it. */
    public const RETENTION_DAYS = 30;

    protected $fillable = [
        'user_id',
        'template_id',
        'name',
        'kind',
        'format',
        'params',
        'status',
        'row_count',
        'sheets',
        'file_path',
        'file_size',
        'duration_ms',
        'error',
        'completed_at',
        'expires_at',
    ];

    protected $casts = [
        'params' => 'array',
        'sheets' => 'array',
        'completed_at' => 'datetime',
        'expires_at' => 'datetime',
    ];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function template(): BelongsTo
    {
        return $this->belongsTo(ReportTemplate::class);
    }
}
