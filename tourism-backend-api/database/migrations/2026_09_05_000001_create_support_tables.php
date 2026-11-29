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
        if (!Schema::hasTable('support_items')) {
            Schema::create('support_items', function (Blueprint $table) {
                $table->id();
                $table->string('type', 32)->default('faq')->index(); // about | faq | hotline
                $table->string('title', 255);
                $table->string('subtitle', 255)->nullable();
                $table->string('category', 100)->default('General')->index();
                $table->text('content');
                $table->string('tag', 100)->nullable();
                $table->string('dial_number', 50)->nullable();
                $table->string('full_number', 100)->nullable();
                $table->string('hours', 100)->nullable();
                $table->string('location', 150)->nullable();
                $table->string('image_url', 500)->nullable();
                $table->integer('sort_order')->default(0);
                $table->boolean('is_active')->default(true)->index();
                $table->timestamps();
            });
        }

        if (!Schema::hasTable('support_inquiries')) {
            Schema::create('support_inquiries', function (Blueprint $table) {
                $table->id();
                $table->string('ticket_code', 32)->unique();
                $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
                $table->string('name', 100);
                $table->string('email', 150);
                $table->string('phone', 30)->nullable();
                $table->string('subject', 150)->nullable();
                $table->text('message');
                $table->string('status', 32)->default('open')->index(); // open | in_progress | resolved | closed
                $table->text('admin_notes')->nullable();
                $table->timestamp('resolved_at')->nullable();
                $table->timestamps();
            });
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('support_inquiries');
        Schema::dropIfExists('support_items');
    }
};
