<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Str;

class Invoice extends Model
{
    use HasFactory;

    protected $table = 'invoices';

    protected $fillable = [
        'invoice_number',
        'booking_id',
        'payment_id',
        'user_id',
        'business_id',
        'subtotal',
        'tax_amount',
        'discount_amount',
        'total_amount',
        'currency',
        'status',
        'issued_date',
        'due_date',
        'paid_at',
        'pdf_url',
    ];

    protected function casts(): array
    {
        return [
            'booking_id' => 'integer',
            'payment_id' => 'integer',
            'user_id' => 'integer',
            'business_id' => 'integer',
            'subtotal' => 'float',
            'tax_amount' => 'float',
            'discount_amount' => 'float',
            'total_amount' => 'float',
            'issued_date' => 'date',
            'due_date' => 'date',
            'paid_at' => 'datetime',
            'created_at' => 'datetime',
            'updated_at' => 'datetime',
        ];
    }

    protected static function boot()
    {
        parent::boot();

        static::creating(function (Invoice $invoice) {
            if (empty($invoice->invoice_number)) {
                $invoice->invoice_number = self::generateInvoiceNumber();
            }
        });
    }

    public static function generateInvoiceNumber(): string
    {
        $prefix = 'INV-' . date('Ymd') . '-';
        do {
            $random = strtoupper(Str::random(5));
            $number = $prefix . $random;
        } while (static::where('invoice_number', $number)->exists());

        return $number;
    }

    public function booking(): BelongsTo
    {
        return $this->belongsTo(Booking::class, 'booking_id');
    }

    public function payment(): BelongsTo
    {
        return $this->belongsTo(Payment::class, 'payment_id');
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public function business(): BelongsTo
    {
        return $this->belongsTo(Business::class, 'business_id');
    }
}
