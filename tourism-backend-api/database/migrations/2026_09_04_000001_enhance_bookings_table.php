<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('bookings', function (Blueprint $table) {
            $table->string('booking_type', 30)->default('general')->after('business_id');
            $table->date('check_in_date')->nullable()->after('booking_date');
            $table->date('check_out_date')->nullable()->after('check_in_date');
            $table->string('pickup_location', 255)->nullable()->after('customer_phone');
            $table->string('dropoff_location', 255)->nullable()->after('pickup_location');
            $table->unsignedInteger('unit_count')->default(1)->after('number_of_guests');
            $table->decimal('deposit_amount', 10, 2)->default(0.00)->after('total_price');
            $table->decimal('paid_amount', 10, 2)->default(0.00)->after('deposit_amount');
            $table->decimal('remaining_balance', 10, 2)->default(0.00)->after('paid_amount');
            $table->string('operational_status', 30)->default('READY')->after('status');
            $table->string('cancellation_policy', 50)->default('flexible')->after('special_requests');
            $table->decimal('refundable_amount', 10, 2)->default(0.00)->after('cancellation_policy');
            $table->decimal('cancellation_fee', 10, 2)->default(0.00)->after('refundable_amount');
            $table->string('qr_code_token', 64)->nullable()->unique()->after('cancellation_fee');
            $table->timestamp('qr_scanned_at')->nullable()->after('qr_code_token');
            $table->unsignedInteger('qr_scanned_by')->nullable()->after('qr_scanned_at');

            $table->foreign('qr_scanned_by')->references('id')->on('users')->nullOnDelete();

            $table->index('booking_type');
            $table->index('operational_status');
            $table->index('payment_status');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('bookings', function (Blueprint $table) {
            $table->dropForeign(['qr_scanned_by']);
            $table->dropColumn([
                'booking_type',
                'check_in_date',
                'check_out_date',
                'pickup_location',
                'dropoff_location',
                'unit_count',
                'deposit_amount',
                'paid_amount',
                'remaining_balance',
                'operational_status',
                'cancellation_policy',
                'refundable_amount',
                'cancellation_fee',
                'qr_code_token',
                'qr_scanned_at',
                'qr_scanned_by',
            ]);
        });
    }
};
