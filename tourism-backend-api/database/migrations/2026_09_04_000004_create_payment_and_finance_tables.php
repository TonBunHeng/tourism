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
        // 1. Payments
        Schema::create('payments', function (Blueprint $table) {
            $table->increments('id');
            $table->string('payment_reference', 64)->unique();
            $table->unsignedInteger('booking_id');
            $table->unsignedInteger('user_id');
            $table->unsignedInteger('business_id');
            $table->decimal('amount', 10, 2);
            $table->string('currency', 10)->default('USD');
            $table->string('payment_method', 50)->default('khqr'); // khqr, aba_payway, acleda, credit_card, bakong, cash
            $table->string('payment_type', 30)->default('full'); // full, deposit, remaining_balance
            $table->string('status', 30)->default('pending'); // pending, processing, paid, partially_paid, failed, expired, cancelled, refund_pending, partially_refunded, refunded
            $table->string('provider_tx_id', 150)->nullable();
            $table->json('provider_response')->nullable();
            $table->string('idempotency_key', 100)->nullable()->unique();
            $table->timestamp('paid_at')->nullable();
            $table->timestamp('expired_at')->nullable();
            $table->timestamps();

            $table->foreign('booking_id')->references('id')->on('bookings')->onDelete('cascade');
            $table->foreign('user_id')->references('id')->on('users')->onDelete('cascade');
            $table->foreign('business_id')->references('id')->on('businesses')->onDelete('cascade');

            $table->index('booking_id');
            $table->index('user_id');
            $table->index('business_id');
            $table->index('status');
            $table->index('payment_method');
            $table->index('payment_reference');
        });

        // 2. Payment Transactions (Log of charges, retries, webhook responses)
        Schema::create('payment_transactions', function (Blueprint $table) {
            $table->increments('id');
            $table->unsignedInteger('payment_id');
            $table->string('transaction_type', 30)->default('charge'); // charge, refund, chargeback, adjustment
            $table->decimal('amount', 10, 2);
            $table->string('currency', 10)->default('USD');
            $table->string('status', 30)->default('success'); // pending, success, failed, reversed
            $table->string('provider_reference', 150)->nullable();
            $table->json('raw_payload')->nullable();
            $table->timestamps();

            $table->foreign('payment_id')->references('id')->on('payments')->onDelete('cascade');
            $table->index('payment_id');
            $table->index('transaction_type');
        });

        // 3. Invoices
        Schema::create('invoices', function (Blueprint $table) {
            $table->increments('id');
            $table->string('invoice_number', 50)->unique();
            $table->unsignedInteger('booking_id');
            $table->unsignedInteger('payment_id')->nullable();
            $table->unsignedInteger('user_id');
            $table->unsignedInteger('business_id');
            $table->decimal('subtotal', 10, 2);
            $table->decimal('tax_amount', 10, 2)->default(0.00);
            $table->decimal('discount_amount', 10, 2)->default(0.00);
            $table->decimal('total_amount', 10, 2);
            $table->string('currency', 10)->default('USD');
            $table->string('status', 30)->default('issued'); // issued, paid, void, refunded
            $table->date('issued_date');
            $table->date('due_date')->nullable();
            $table->timestamp('paid_at')->nullable();
            $table->string('pdf_url', 255)->nullable();
            $table->timestamps();

            $table->foreign('booking_id')->references('id')->on('bookings')->onDelete('cascade');
            $table->foreign('payment_id')->references('id')->on('payments')->nullOnDelete();
            $table->foreign('user_id')->references('id')->on('users')->onDelete('cascade');
            $table->foreign('business_id')->references('id')->on('businesses')->onDelete('cascade');

            $table->index('invoice_number');
            $table->index('booking_id');
            $table->index('business_id');
            $table->index('status');
        });

        // 4. Refunds
        Schema::create('refunds', function (Blueprint $table) {
            $table->increments('id');
            $table->string('refund_reference', 64)->unique();
            $table->unsignedInteger('booking_id');
            $table->unsignedInteger('payment_id')->nullable();
            $table->unsignedInteger('requested_by');
            $table->decimal('amount', 10, 2);
            $table->decimal('cancellation_fee', 10, 2)->default(0.00);
            $table->decimal('net_refund_amount', 10, 2);
            $table->string('currency', 10)->default('USD');
            $table->text('reason')->nullable();
            $table->string('status', 30)->default('pending'); // pending, approved, rejected, processed, failed
            $table->unsignedInteger('reviewed_by')->nullable();
            $table->text('rejection_reason')->nullable();
            $table->string('provider_refund_id', 150)->nullable();
            $table->timestamp('reviewed_at')->nullable();
            $table->timestamp('processed_at')->nullable();
            $table->timestamps();

            $table->foreign('booking_id')->references('id')->on('bookings')->onDelete('cascade');
            $table->foreign('payment_id')->references('id')->on('payments')->nullOnDelete();
            $table->foreign('requested_by')->references('id')->on('users')->onDelete('cascade');
            $table->foreign('reviewed_by')->references('id')->on('users')->nullOnDelete();

            $table->index('refund_reference');
            $table->index('booking_id');
            $table->index('status');
        });

        // 5. Commission Settings
        Schema::create('commission_settings', function (Blueprint $table) {
            $table->increments('id');
            $table->string('name', 100);
            $table->string('scope', 30)->default('platform_default'); // platform_default, category, business
            $table->unsignedInteger('category_id')->nullable();
            $table->unsignedInteger('business_id')->nullable();
            $table->decimal('rate_percentage', 5, 2)->default(10.00); // e.g. 10.00%
            $table->decimal('fixed_fee', 10, 2)->default(0.00);
            $table->boolean('is_active')->default(true);
            $table->timestamps();

            $table->foreign('category_id')->references('id')->on('categories')->nullOnDelete();
            $table->foreign('business_id')->references('id')->on('businesses')->nullOnDelete();
            $table->index('scope');
        });

        // 6. Commission Transactions
        Schema::create('commission_transactions', function (Blueprint $table) {
            $table->increments('id');
            $table->unsignedInteger('booking_id');
            $table->unsignedInteger('payment_id');
            $table->unsignedInteger('business_id');
            $table->decimal('gross_amount', 10, 2);
            $table->decimal('commission_rate', 5, 2);
            $table->decimal('commission_amount', 10, 2);
            $table->decimal('business_net_amount', 10, 2);
            $table->string('currency', 10)->default('USD');
            $table->string('status', 30)->default('accrued'); // accrued, settled, refunded
            $table->timestamps();

            $table->foreign('booking_id')->references('id')->on('bookings')->onDelete('cascade');
            $table->foreign('payment_id')->references('id')->on('payments')->onDelete('cascade');
            $table->foreign('business_id')->references('id')->on('businesses')->onDelete('cascade');

            $table->index('booking_id');
            $table->index('business_id');
            $table->index('status');
        });

        // 7. Business Balances
        Schema::create('business_balances', function (Blueprint $table) {
            $table->increments('id');
            $table->unsignedInteger('business_id')->unique();
            $table->decimal('total_earnings', 12, 2)->default(0.00);
            $table->decimal('total_commission_paid', 12, 2)->default(0.00);
            $table->decimal('available_balance', 12, 2)->default(0.00);
            $table->decimal('pending_balance', 12, 2)->default(0.00);
            $table->decimal('total_withdrawn', 12, 2)->default(0.00);
            $table->string('currency', 10)->default('USD');
            $table->timestamps();

            $table->foreign('business_id')->references('id')->on('businesses')->onDelete('cascade');
        });

        // 8. Payouts (Business Settlements)
        Schema::create('payouts', function (Blueprint $table) {
            $table->increments('id');
            $table->string('payout_reference', 64)->unique();
            $table->unsignedInteger('business_id');
            $table->unsignedInteger('requested_by');
            $table->decimal('amount', 10, 2);
            $table->string('currency', 10)->default('USD');
            $table->string('payout_method', 50)->default('bakong'); // bakong, aba_account, bank_transfer
            $table->string('account_name', 150);
            $table->string('account_number', 100);
            $table->string('bank_name', 100)->nullable();
            $table->string('status', 30)->default('pending'); // pending, approved, processing, completed, rejected
            $table->unsignedInteger('approved_by')->nullable();
            $table->string('settlement_reference', 150)->nullable();
            $table->text('notes')->nullable();
            $table->text('rejection_reason')->nullable();
            $table->timestamp('approved_at')->nullable();
            $table->timestamp('processed_at')->nullable();
            $table->timestamps();

            $table->foreign('business_id')->references('id')->on('businesses')->onDelete('cascade');
            $table->foreign('requested_by')->references('id')->on('users')->onDelete('cascade');
            $table->foreign('approved_by')->references('id')->on('users')->nullOnDelete();

            $table->index('payout_reference');
            $table->index('business_id');
            $table->index('status');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('payouts');
        Schema::dropIfExists('business_balances');
        Schema::dropIfExists('commission_transactions');
        Schema::dropIfExists('commission_settings');
        Schema::dropIfExists('refunds');
        Schema::dropIfExists('invoices');
        Schema::dropIfExists('payment_transactions');
        Schema::dropIfExists('payments');
    }
};
