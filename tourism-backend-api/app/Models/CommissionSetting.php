<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class CommissionSetting extends Model
{
    use HasFactory;

    protected $table = 'commission_settings';

    protected $fillable = [
        'name',
        'scope',
        'category_id',
        'business_id',
        'rate_percentage',
        'fixed_fee',
        'is_active',
    ];

    protected function casts(): array
    {
        return [
            'category_id' => 'integer',
            'business_id' => 'integer',
            'rate_percentage' => 'float',
            'fixed_fee' => 'float',
            'is_active' => 'boolean',
            'created_at' => 'datetime',
            'updated_at' => 'datetime',
        ];
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class, 'category_id');
    }

    public function business(): BelongsTo
    {
        return $this->belongsTo(Business::class, 'business_id');
    }

    /**
     * Resolve effective commission rate for a given business and category.
     */
    public static function resolveRate(?Business $business): float
    {
        if ($business) {
            // 1. Business-specific override
            $bizRule = self::where('business_id', $business->id)->where('is_active', true)->first();
            if ($bizRule) {
                return (float) $bizRule->rate_percentage;
            }

            // 2. Category-specific override
            if ($business->category_id) {
                $catRule = self::where('category_id', $business->category_id)->where('is_active', true)->first();
                if ($catRule) {
                    return (float) $catRule->rate_percentage;
                }
            }
        }

        // 3. Platform default
        $default = self::where('scope', 'platform_default')->where('is_active', true)->first();
        return $default ? (float) $default->rate_percentage : 10.00;
    }
}
