<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('announcements', function (Blueprint $table) {
            $table->increments('id');
            $table->string('title', 150);
            $table->text('message');
            $table->string('category', 30)->default('General'); // General, Offers, Events, Safety, System
            $table->string('link', 255)->nullable();
            $table->string('audience', 40); // all, tourists, business_owners, guides, staff, business_customers, specific_users
            $table->json('audience_filter')->nullable(); // { business_id } | { user_ids: [] }
            $table->boolean('send_email')->default(false);
            $table->string('status', 20)->default('scheduled'); // scheduled, sending, sent, cancelled, failed
            $table->timestamp('scheduled_at')->nullable();
            $table->timestamp('sent_at')->nullable();
            $table->unsignedInteger('recipients_count')->default(0);
            $table->unsignedInteger('skipped_count')->default(0); // opted out via notification settings
            $table->unsignedInteger('emailed_count')->default(0);
            $table->text('failure_reason')->nullable();
            $table->unsignedInteger('created_by')->nullable();
            $table->timestamps();

            $table->foreign('created_by', 'fk_announcements_creator')
                  ->references('id')
                  ->on('users')
                  ->onDelete('set null')
                  ->onUpdate('cascade');

            $table->index(['status', 'scheduled_at'], 'idx_announcements_status_scheduled');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('announcements');
    }
};
