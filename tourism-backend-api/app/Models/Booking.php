<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

class Booking extends Model
{
    use HasFactory;

    // Platform Booking Statuses
    public const STATUS_DRAFT = 'draft';
    public const STATUS_PENDING = 'pending';
    public const STATUS_AWAITING_PAYMENT = 'awaiting_payment';
    public const STATUS_PENDING_CONFIRMATION = 'pending_confirmation';
    public const STATUS_CONFIRMED = 'confirmed';
    public const STATUS_REJECTED = 'rejected';
    public const STATUS_CANCELLED = 'cancelled';
    public const STATUS_EXPIRED = 'expired';
    public const STATUS_IN_PROGRESS = 'in_progress';
    public const STATUS_COMPLETED = 'completed';
    public const STATUS_REFUND_PENDING = 'refund_pending';
    public const STATUS_REFUNDED = 'refunded';

    // Payment Statuses
    public const PAYMENT_UNPAID = 'unpaid';
    public const PAYMENT_PENDING = 'pending';
    public const PAYMENT_PROCESSING = 'processing';
    public const PAYMENT_PAID = 'paid';
    public const PAYMENT_PARTIALLY_PAID = 'partially_paid';
    public const PAYMENT_FAILED = 'failed';
    public const PAYMENT_EXPIRED = 'expired';
    public const PAYMENT_CANCELLED = 'cancelled';
    public const PAYMENT_REFUND_PENDING = 'refund_pending';
    public const PAYMENT_PARTIALLY_REFUNDED = 'partially_refunded';
    public const PAYMENT_REFUNDED = 'refunded';

    // Operational Statuses
    public const OP_ASSIGNED = 'ASSIGNED';
    public const OP_ACCEPTED = 'ACCEPTED';
    public const OP_PREPARING = 'PREPARING';
    public const OP_READY = 'READY';
    public const OP_CHECKED_IN = 'CHECKED_IN';
    public const OP_IN_PROGRESS = 'IN_PROGRESS';
    public const OP_COMPLETED = 'COMPLETED';
    public const OP_NO_SHOW = 'NO_SHOW';

    // Booking Types
    public const TYPE_HOTEL = 'hotel';
    public const TYPE_RESTAURANT = 'restaurant';
    public const TYPE_TOUR = 'tour';
    public const TYPE_TRANSPORT = 'transport';
    public const TYPE_ATTRACTION = 'attraction';
    public const TYPE_GENERAL = 'general';

    protected $table = 'bookings';

    protected $fillable = [
        'booking_reference',
        'user_id',
        'business_id',
        'booking_type',
        'service_id',
        'customer_name',
        'customer_email',
        'customer_phone',
        'pickup_location',
        'dropoff_location',
        'booking_date',
        'booking_time',
        'check_in_date',
        'check_out_date',
        'number_of_guests',
        'unit_count',
        'total_price',
        'deposit_amount',
        'paid_amount',
        'remaining_balance',
        'currency',
        'status',
        'operational_status',
        'payment_status',
        'special_requests',
        'cancellation_policy',
        'refundable_amount',
        'cancellation_fee',
        'qr_code_token',
        'qr_scanned_at',
        'qr_scanned_by',
        'rejection_reason',
        'cancellation_reason',
        'confirmed_at',
        'cancelled_at',
        'completed_at',
    ];

    protected function casts(): array
    {
        return [
            'user_id' => 'integer',
            'business_id' => 'integer',
            'service_id' => 'integer',
            'booking_date' => 'date',
            'check_in_date' => 'date',
            'check_out_date' => 'date',
            'number_of_guests' => 'integer',
            'unit_count' => 'integer',
            'total_price' => 'float',
            'deposit_amount' => 'float',
            'paid_amount' => 'float',
            'remaining_balance' => 'float',
            'refundable_amount' => 'float',
            'cancellation_fee' => 'float',
            'qr_scanned_by' => 'integer',
            'qr_scanned_at' => 'datetime',
            'confirmed_at' => 'datetime',
            'cancelled_at' => 'datetime',
            'completed_at' => 'datetime',
            'created_at' => 'datetime',
            'updated_at' => 'datetime',
        ];
    }

    protected static function boot()
    {
        parent::boot();

        static::creating(function (Booking $booking) {
            if (empty($booking->booking_reference)) {
                $booking->booking_reference = self::generateUniqueReference();
            }
            if (empty($booking->qr_code_token)) {
                $booking->qr_code_token = self::generateUniqueQrToken();
            }
            if (!isset($booking->remaining_balance)) {
                $booking->remaining_balance = max(0.00, (float) $booking->total_price - (float) ($booking->paid_amount ?? 0.00));
            }
        });
    }

    public static function generateUniqueReference(): string
    {
        $datePrefix = 'BK-' . date('Ymd') . '-';
        do {
            $random = strtoupper(Str::random(5));
            $reference = $datePrefix . $random;
        } while (static::where('booking_reference', $reference)->exists());

        return $reference;
    }

    public static function generateUniqueQrToken(): string
    {
        do {
            $token = 'AVBK-' . Str::random(32);
        } while (static::where('qr_code_token', $token)->exists());

        return $token;
    }

    // Relationships
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public function business(): BelongsTo
    {
        return $this->belongsTo(Business::class, 'business_id');
    }

    public function service(): BelongsTo
    {
        return $this->belongsTo(BusinessService::class, 'service_id');
    }

    public function businessService(): BelongsTo
    {
        return $this->belongsTo(BusinessService::class, 'service_id');
    }

    public function payments(): HasMany
    {
        return $this->hasMany(Payment::class, 'booking_id');
    }

    public function items(): HasMany
    {
        return $this->hasMany(BookingItem::class, 'booking_id');
    }

    public function assignments(): HasMany
    {
        return $this->hasMany(BookingAssignment::class, 'booking_id');
    }

    public function statusHistory(): HasMany
    {
        return $this->hasMany(BookingStatusHistory::class, 'booking_id')->latest();
    }

    public function invoices(): HasMany
    {
        return $this->hasMany(Invoice::class, 'booking_id');
    }

    public function refunds(): HasMany
    {
        return $this->hasMany(Refund::class, 'booking_id');
    }

    public function qrScanner(): BelongsTo
    {
        return $this->belongsTo(User::class, 'qr_scanned_by');
    }

    // Status transition logger
    public function transitionToStatus(string $newStatus, ?int $userId = null, ?string $reason = null, array $meta = []): void
    {
        $oldStatus = $this->status;
        $this->status = $newStatus;

        if ($newStatus === self::STATUS_CONFIRMED) {
            $this->confirmed_at = now();
        } elseif ($newStatus === self::STATUS_CANCELLED) {
            $this->cancelled_at = now();
            if ($reason) $this->cancellation_reason = $reason;
        } elseif ($newStatus === self::STATUS_COMPLETED) {
            $this->completed_at = now();
            $this->operational_status = self::OP_COMPLETED;
        } elseif ($newStatus === self::STATUS_REJECTED) {
            if ($reason) $this->rejection_reason = $reason;
        }

        $this->save();

        BookingStatusHistory::create([
            'booking_id' => $this->id,
            'changed_by_user_id' => $userId,
            'old_status' => $oldStatus,
            'new_status' => $newStatus,
            'old_operational_status' => $this->operational_status,
            'new_operational_status' => $this->operational_status,
            'reason' => $reason,
            'metadata' => $meta,
        ]);
    }

    // Operational status transition
    public function transitionOperationalStatus(string $newOpStatus, ?int $userId = null, ?string $reason = null, array $meta = []): void
    {
        $oldOp = $this->operational_status;
        $this->operational_status = $newOpStatus;

        if ($newOpStatus === self::OP_COMPLETED && $this->status !== self::STATUS_COMPLETED) {
            $this->status = self::STATUS_COMPLETED;
            $this->completed_at = now();
        }

        $this->save();

        BookingStatusHistory::create([
            'booking_id' => $this->id,
            'changed_by_user_id' => $userId,
            'old_status' => $this->status,
            'new_status' => $this->status,
            'old_operational_status' => $oldOp,
            'new_operational_status' => $newOpStatus,
            'reason' => $reason,
            'metadata' => $meta,
        ]);
    }

    // Policy & Rules
    public function canBeCancelled(): bool
    {
        return !in_array($this->status, [
            self::STATUS_CANCELLED,
            self::STATUS_COMPLETED,
            self::STATUS_REFUNDED,
        ], true);
    }

    public function canBeConfirmed(): bool
    {
        return in_array($this->status, [
            self::STATUS_PENDING,
            self::STATUS_AWAITING_PAYMENT,
            self::STATUS_PENDING_CONFIRMATION,
        ], true);
    }

    public function canBeRejected(): bool
    {
        return in_array($this->status, [
            self::STATUS_PENDING,
            self::STATUS_PENDING_CONFIRMATION,
            self::STATUS_AWAITING_PAYMENT,
        ], true);
    }

    public function canBeCompleted(): bool
    {
        return in_array($this->status, [
            self::STATUS_CONFIRMED,
            self::STATUS_IN_PROGRESS,
        ], true);
    }

    public function isPaid(): bool
    {
        return in_array($this->payment_status, [self::PAYMENT_PAID], true);
    }

    public function isDepositPaid(): bool
    {
        return in_array($this->payment_status, [self::PAYMENT_PARTIALLY_PAID, self::PAYMENT_PAID], true);
    }
}
