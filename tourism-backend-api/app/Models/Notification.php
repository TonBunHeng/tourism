<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Notification extends Model
{
    use HasFactory;

    protected $table = 'notifications';

    protected $fillable = [
        'user_id',
        'type',
        'category',
        'title',
        'description',
        'link',
        'read',
        'read_at',
        'data',
    ];

    protected function casts(): array
    {
        return [
            'read' => 'boolean',
            'read_at' => 'datetime',
            'data' => 'array',
            'created_at' => 'datetime',
            'updated_at' => 'datetime',
        ];
    }

    public function user()
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public function scopeUnread($query)
    {
        return $query->where('read', false);
    }

    public function markAsRead(): bool
    {
        return $this->update([
            'read' => true,
            'read_at' => now(),
        ]);
    }

    /**
     * Create a notification record cleanly, updating an existing identical notification instead of duplicating it.
     */
    public static function createNotification(array $data): self
    {
        $userId = $data['user_id'] ?? null;
        $type = $data['type'] ?? 'system';
        $category = $data['category'] ?? 'System';
        $title = $data['title'] ?? 'Notification';
        $description = $data['description'] ?? null;
        $isRead = (bool) ($data['read'] ?? false);

        $existingQuery = self::query()
            ->where('type', $type)
            ->where('category', $category)
            ->where('title', $title);

        if ($userId === null) {
            $existingQuery->whereNull('user_id');
        } else {
            $existingQuery->where('user_id', $userId);
        }

        if ($description === null) {
            $existingQuery->whereNull('description');
        } else {
            $existingQuery->where('description', $description);
        }

        $existing = $existingQuery->orderByDesc('created_at')->orderByDesc('id')->first();
        if ($existing) {
            $existing->forceFill([
                'link' => $data['link'] ?? $existing->link,
                'read' => $isRead,
                'read_at' => $isRead ? now() : null,
                'data' => $data['data'] ?? $existing->data,
                'created_at' => now(),
                'updated_at' => now(),
            ])->save();

            return $existing;
        }

        return self::create([
            'user_id' => $userId,
            'type' => $type,
            'category' => $category,
            'title' => $title,
            'description' => $description,
            'link' => $data['link'] ?? null,
            'read' => $isRead,
            'read_at' => $isRead ? now() : null,
            'data' => $data['data'] ?? null,
        ]);
    }
}
