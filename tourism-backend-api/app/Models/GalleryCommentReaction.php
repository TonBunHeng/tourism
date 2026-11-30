<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class GalleryCommentReaction extends Model
{
    use HasFactory;

    protected $table = 'gallery_comment_reactions';

    protected $fillable = [
        'gallery_comment_id',
        'user_id',
        'reaction',
    ];

    protected function casts(): array
    {
        return [
            'gallery_comment_id' => 'integer',
            'user_id' => 'integer',
            'created_at' => 'datetime',
            'updated_at' => 'datetime',
        ];
    }

    public function comment()
    {
        return $this->belongsTo(GalleryComment::class, 'gallery_comment_id');
    }

    public function user()
    {
        return $this->belongsTo(User::class, 'user_id');
    }
}
