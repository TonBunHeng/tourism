<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Saved export settings (what to export, period, filters, format) that can be run again.
        Schema::create('report_templates', function (Blueprint $table) {
            $table->id();
            // users.id is INT UNSIGNED in this schema, so the key is declared explicitly.
            $table->unsignedInteger('user_id')->nullable();
            $table->foreign('user_id', 'fk_report_templates_user')->references('id')->on('users')->nullOnDelete();
            $table->string('name', 120);
            $table->string('description', 255)->nullable();
            $table->string('kind', 20); // datasets | insights | audit
            $table->string('format', 10)->default('xlsx'); // xlsx | csv
            $table->json('params');
            $table->boolean('is_shared')->default(false);
            $table->timestamp('last_used_at')->nullable();
            $table->timestamps();

            $table->index(['kind', 'is_shared']);
        });

        // One row per generated file: the report history.
        Schema::create('report_exports', function (Blueprint $table) {
            $table->id();
            $table->unsignedInteger('user_id')->nullable();
            $table->foreign('user_id', 'fk_report_exports_user')->references('id')->on('users')->nullOnDelete();
            $table->foreignId('template_id')->nullable()->constrained('report_templates')->nullOnDelete();
            $table->string('name', 160);
            $table->string('kind', 20);
            $table->string('format', 10);
            $table->json('params');
            $table->string('status', 20)->default('processing'); // processing | ready | failed | expired
            $table->unsignedInteger('row_count')->nullable();
            $table->json('sheets')->nullable(); // [{name, rows, truncated}]
            $table->string('file_path')->nullable();
            $table->unsignedBigInteger('file_size')->nullable();
            $table->unsignedInteger('duration_ms')->nullable();
            $table->string('error', 255)->nullable();
            $table->timestamp('completed_at')->nullable();
            $table->timestamp('expires_at')->nullable();
            $table->timestamps();

            $table->index(['user_id', 'created_at']);
            $table->index(['status', 'expires_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('report_exports');
        Schema::dropIfExists('report_templates');
    }
};
