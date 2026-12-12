<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Announcement extends Model
{
    public const STATUS_SCHEDULED = 'scheduled';
    public const STATUS_SENDING = 'sending';
    public const STATUS_SENT = 'sent';
    public const STATUS_CANCELLED = 'cancelled';
    public const STATUS_FAILED = 'failed';

    public const CATEGORIES = ['General', 'Offers', 'Events', 'Safety', 'System'];

    public const AUDIENCES = [
        'all',
        'tourists',
        'business_owners',
        'guides',
        'staff',
        'business_customers',
        'specific_users',
    ];

    protected $fillable = [
        'title',
        'message',
        'category',
        'link',
        'audience',
        'audience_filter',
        'send_email',
        'status',
        'scheduled_at',
        'sent_at',
        'recipients_count',
        'skipped_count',
        'emailed_count',
        'failure_reason',
        'created_by',
    ];

    protected function casts(): array
    {
        return [
            'audience_filter' => 'array',
            'send_email' => 'boolean',
            'scheduled_at' => 'datetime',
            'sent_at' => 'datetime',
            'recipients_count' => 'integer',
            'skipped_count' => 'integer',
            'emailed_count' => 'integer',
        ];
    }

    public function creator()
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function scopeDue($query)
    {
        return $query->where('status', self::STATUS_SCHEDULED)
            ->where('scheduled_at', '<=', now());
    }
}
