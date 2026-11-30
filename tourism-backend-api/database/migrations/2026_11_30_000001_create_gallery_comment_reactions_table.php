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
        Schema::create('gallery_comment_reactions', function (Blueprint $table) {
            $table->increments('id');
            $table->unsignedInteger('gallery_comment_id');
            $table->unsignedInteger('user_id');
            $table->enum('reaction', ['like', 'dislike']);
            $table->timestamps();

            $table->foreign('gallery_comment_id', 'fk_gallery_comment_reaction_comment')
                ->references('id')
                ->on('gallery_comments')
                ->onDelete('cascade')
                ->onUpdate('cascade');

            $table->foreign('user_id', 'fk_gallery_comment_reaction_user')
                ->references('id')
                ->on('users')
                ->onDelete('cascade')
                ->onUpdate('cascade');

            $table->unique(['gallery_comment_id', 'user_id'], 'uniq_gallery_comment_user_reaction');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('gallery_comment_reactions');
    }
};
