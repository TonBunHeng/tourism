<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class BusinessMember extends Model
{
    use HasFactory;

    public const ROLE_BUSINESS_MANAGER = 'business_manager';
    public const ROLE_HOTEL_STAFF = 'hotel_staff';
    public const ROLE_RESTAURANT_STAFF = 'restaurant_staff';
    public const ROLE_TOUR_GUIDE = 'tour_guide';
    public const ROLE_DRIVER = 'driver';
    public const ROLE_BOOKING_MANAGER = 'booking_manager';
    public const ROLE_FINANCE_STAFF = 'finance_staff';

    protected $table = 'business_members';

    protected $fillable = [
        'business_id',
        'user_id',
        'role',
        'permissions',
        'is_active',
    ];

    protected function casts(): array
    {
        return [
            'business_id' => 'integer',
            'user_id' => 'integer',
            'permissions' => 'array',
            'is_active' => 'boolean',
            'created_at' => 'datetime',
            'updated_at' => 'datetime',
        ];
    }

    public function business(): BelongsTo
    {
        return $this->belongsTo(Business::class, 'business_id');
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public function hasPermission(string $permission): bool
    {
        if (in_array($this->role, [self::ROLE_BUSINESS_MANAGER], true)) {
            return true;
        }

        $perms = $this->permissions ?? [];
        return in_array($permission, $perms, true);
    }
}
