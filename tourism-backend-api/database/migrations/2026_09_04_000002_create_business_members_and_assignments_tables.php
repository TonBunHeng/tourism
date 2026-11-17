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
        // 1. Business Members (Staff management & roles)
        Schema::create('business_members', function (Blueprint $table) {
            $table->increments('id');
            $table->unsignedInteger('business_id');
            $table->unsignedInteger('user_id');
            $table->string('role', 50)->default('hotel_staff');
            $table->json('permissions')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();

            $table->foreign('business_id')->references('id')->on('businesses')->onDelete('cascade');
            $table->foreign('user_id')->references('id')->on('users')->onDelete('cascade');

            $table->unique(['business_id', 'user_id', 'role']);
            $table->index(['business_id', 'role']);
            $table->index('user_id');
        });

        // 2. Booking Assignments (Assigning staff, drivers, tour guides)
        Schema::create('booking_assignments', function (Blueprint $table) {
            $table->increments('id');
            $table->unsignedInteger('booking_id');
            $table->unsignedInteger('assigned_user_id');
            $table->unsignedInteger('assigned_by_user_id')->nullable();
            $table->string('role', 50)->default('staff');
            $table->text('notes')->nullable();
            $table->string('status', 30)->default('ASSIGNED');
            $table->timestamp('assigned_at')->nullable();
            $table->timestamp('completed_at')->nullable();
            $table->timestamps();

            $table->foreign('booking_id')->references('id')->on('bookings')->onDelete('cascade');
            $table->foreign('assigned_user_id')->references('id')->on('users')->onDelete('cascade');
            $table->foreign('assigned_by_user_id')->references('id')->on('users')->nullOnDelete();

            $table->index('booking_id');
            $table->index('assigned_user_id');
            $table->index('status');
        });

        // 3. Booking Status History (Audit trail of booking transitions)
        Schema::create('booking_status_history', function (Blueprint $table) {
            $table->increments('id');
            $table->unsignedInteger('booking_id');
            $table->unsignedInteger('changed_by_user_id')->nullable();
            $table->string('old_status', 50)->nullable();
            $table->string('new_status', 50);
            $table->string('old_operational_status', 50)->nullable();
            $table->string('new_operational_status', 50)->nullable();
            $table->text('reason')->nullable();
            $table->json('metadata')->nullable();
            $table->timestamps();

            $table->foreign('booking_id')->references('id')->on('bookings')->onDelete('cascade');
            $table->foreign('changed_by_user_id')->references('id')->on('users')->nullOnDelete();

            $table->index('booking_id');
            $table->index('new_status');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('booking_status_history');
        Schema::dropIfExists('booking_assignments');
        Schema::dropIfExists('business_members');
    }
};
