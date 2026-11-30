<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;

class User extends Authenticatable
{
    use HasApiTokens, HasFactory, Notifiable;

    public const ROLE_SUPER_ADMIN = 'super_admin';
    public const ROLE_ADMIN = 'admin';
    public const ROLE_GUIDE_EDITOR = 'guide_editor';
    public const ROLE_BUSINESS_OWNER = 'business_owner';
    public const ROLE_USER = 'user';

    public const STANDARD_PERMISSIONS = [
        'dashboard',
        'bookings',
        'tours',
        'guides',
        'places',
        'categories',
        'provinces',
        'galleries',
        'events',
        'ratings',
        'favorites',
        'notifications',
        'support',
    ];

    public const PRIVILEGED_PERMISSIONS = [
        'businesses',
        'finance',
        'reports',
        'users',
        'tracking',
        'security',
        'settings',
        'deletion_requests',
    ];

    public const ALL_PERMISSIONS = [
        'dashboard',
        'bookings',
        'tours',
        'guides',
        'places',
        'categories',
        'provinces',
        'galleries',
        'events',
        'ratings',
        'favorites',
        'notifications',
        'support',
        'businesses',
        'finance',
        'reports',
        'users',
        'tracking',
        'security',
        'settings',
        'deletion_requests',
    ];

    protected $table = 'users';

    protected $fillable = [
        'name',
        'email',
        'phone',
        'password_hash',
        'provider',
        'provider_id',
        'provider_email',
        'email_verified_at',
        'avatar',
        'role',
        'permissions',
        'status',
        'location',
        'verified',
        'two_factor_auth',
        'subscription',
        'activity_level',
        'bio',
        'last_active_at',
        'license_no',
        'languages',
        'daily_rate',
        'experience_years',
        'specialties',
        'rating',
        'reviews_count',
    ];

    protected $hidden = [
        'password_hash',
    ];

    protected function casts(): array
    {
        return [
            'verified' => 'boolean',
            'two_factor_auth' => 'boolean',
            'permissions' => 'array',
            'email_verified_at' => 'datetime',
            'last_active_at' => 'datetime',
            'created_at' => 'datetime',
            'updated_at' => 'datetime',
            'languages' => 'array',
            'daily_rate' => 'float',
            'rating' => 'float',
            'experience_years' => 'integer',
            'reviews_count' => 'integer',
        ];
    }

    /**
     * Normalize arbitrary role representations into canonical values.
     */
    public static function normalizeRole(?string $role): string
    {
        if (!$role) {
            return self::ROLE_USER;
        }

        $cleaned = strtolower(trim($role));
        $cleaned = str_replace([' ', '/', '-'], '_', $cleaned);
        $cleaned = preg_replace('/_+/', '_', $cleaned);

        return match ($cleaned) {
            'super_admin', 'superadmin' => self::ROLE_SUPER_ADMIN,
            'admin', 'administrator' => self::ROLE_ADMIN,
            'guide_editor', 'tourism_content_editor', 'content_editor', 'guide', 'editor' => self::ROLE_GUIDE_EDITOR,
            'business_owner', 'business', 'owner', 'businessowner' => self::ROLE_BUSINESS_OWNER,
            'user', 'tourist', 'traveler', 'member' => self::ROLE_USER,
            default => self::ROLE_USER,
        };
    }

    /**
     * Mutator to always persist normalized role string.
     */
    public function setRoleAttribute($value): void
    {
        $this->attributes['role'] = self::normalizeRole(is_string($value) ? $value : null);
    }

    /**
     * Override default Laravel password column name (password -> password_hash).
     */
    public function getAuthPassword()
    {
        return $this->password_hash;
    }

    public function businesses()
    {
        return $this->hasMany(Business::class, 'owner_id');
    }

    public function businessMemberships()
    {
        return $this->hasMany(BusinessMember::class, 'user_id');
    }

    public function assignments()
    {
        return $this->hasMany(BookingAssignment::class, 'assigned_user_id');
    }

    public function payments()
    {
        return $this->hasMany(Payment::class, 'user_id');
    }

    public function refunds()
    {
        return $this->hasMany(Refund::class, 'requested_by');
    }

    public function bookings()
    {
        return $this->hasMany(Booking::class, 'user_id');
    }

    public function trips()
    {
        return $this->hasMany(Trip::class, 'user_id');
    }

    public function reviews()
    {
        return $this->hasMany(Review::class, 'user_id');
    }

    public function reviewReplies()
    {
        return $this->hasMany(ReviewReply::class, 'user_id');
    }

    public function favorites()
    {
        return $this->hasMany(Favorite::class, 'user_id');
    }

    public function galleryMedia()
    {
        return $this->hasMany(GalleryMedia::class, 'uploaded_by_user_id');
    }

    public function deletionRequests()
    {
        return $this->hasMany(DeletionRequest::class, 'user_id');
    }

    public function achievements()
    {
        return $this->hasMany(UserAchievement::class, 'user_id');
    }

    public function notifications()
    {
        return $this->hasMany(Notification::class, 'user_id');
    }

    public function notificationSetting()
    {
        return $this->hasOne(UserNotificationSetting::class, 'user_id');
    }

    public function pushSubscriptions()
    {
        return $this->hasMany(PushSubscription::class, 'user_id');
    }

    public function galleryComments()
    {
        return $this->hasMany(GalleryComment::class, 'user_id');
    }

    public function galleryLikes()
    {
        return $this->hasMany(GalleryLike::class, 'user_id');
    }

    public function isOnline(): bool
    {
        if (!$this->last_active_at) {
            return false;
        }

        return $this->last_active_at->greaterThanOrEqualTo(now()->subMinutes(5));
    }

    public function isSuperAdmin(): bool
    {
        return self::normalizeRole($this->role) === self::ROLE_SUPER_ADMIN;
    }

    public function isAdmin(): bool
    {
        return in_array(self::normalizeRole($this->role), [self::ROLE_SUPER_ADMIN, self::ROLE_ADMIN], true);
    }

    public function isGuideEditor(): bool
    {
        return self::normalizeRole($this->role) === self::ROLE_GUIDE_EDITOR;
    }

    public function isBusinessOwner(): bool
    {
        return self::normalizeRole($this->role) === self::ROLE_BUSINESS_OWNER;
    }

    public function isTourist(): bool
    {
        return self::normalizeRole($this->role) === self::ROLE_USER;
    }

    public function hasRole(string|array $roles): bool
    {
        $currentRole = self::normalizeRole($this->role);
        $roleList = is_array($roles) ? $roles : func_get_args();
        $normalizedList = array_map([self::class, 'normalizeRole'], $roleList);

        return in_array($currentRole, $normalizedList, true);
    }

    public static function defaultPermissionsForRole(?string $role): array
    {
        return match (self::normalizeRole($role)) {
            self::ROLE_SUPER_ADMIN => self::ALL_PERMISSIONS,
            self::ROLE_ADMIN => array_values(array_diff(self::ALL_PERMISSIONS, ['deletion_requests'])),
            self::ROLE_GUIDE_EDITOR => self::STANDARD_PERMISSIONS,
            default => [],
        };
    }

    public static function normalizePermissions(?array $permissions): array
    {
        if (!is_array($permissions)) {
            return [];
        }

        $clean = array_map(fn ($p) => strtolower(trim((string) $p)), $permissions);

        return array_values(array_intersect(self::ALL_PERMISSIONS, array_unique($clean)));
    }

    public function getEffectivePermissions(): array
    {
        if ($this->isSuperAdmin()) {
            return self::ALL_PERMISSIONS;
        }

        if ($this->permissions === null) {
            return self::defaultPermissionsForRole($this->role);
        }

        return self::normalizePermissions($this->permissions);
    }

    public function hasPermission(string $permission): bool
    {
        if ($this->isSuperAdmin()) {
            return true;
        }

        return in_array(strtolower(trim($permission)), $this->getEffectivePermissions(), true);
    }

    public function hasAnyPermission(array $permissions): bool
    {
        if ($this->isSuperAdmin()) {
            return true;
        }

        $effective = $this->getEffectivePermissions();
        foreach ($permissions as $permission) {
            if (in_array(strtolower(trim($permission)), $effective, true)) {
                return true;
            }
        }

        return false;
    }

    public function canAccessAdminPanel(): bool
    {
        if ($this->isSuperAdmin()) {
            return true;
        }

        if (in_array(self::normalizeRole($this->role), [self::ROLE_ADMIN, self::ROLE_GUIDE_EDITOR], true)) {
            return !empty($this->getEffectivePermissions());
        }

        return !empty($this->getEffectivePermissions());
    }

    public function canModerate(): bool
    {
        return in_array(self::normalizeRole($this->role), [
            self::ROLE_SUPER_ADMIN,
            self::ROLE_ADMIN,
            self::ROLE_GUIDE_EDITOR,
        ], true) || !empty($this->getEffectivePermissions());
    }

    public function getOnlineStatusAttribute(): string
    {
        if ($this->isOnline()) {
            return 'Online Now';
        }

        if ($this->last_active_at) {
            return $this->last_active_at->diffForHumans();
        }

        return 'Offline';
    }

    public function getLastActiveHumanAttribute(): string
    {
        if ($this->isOnline()) {
            return 'Online Now';
        }

        if ($this->last_active_at) {
            return $this->last_active_at->diffForHumans();
        }

        return 'Never';
    }
}
