<?php

namespace App\Traits;

use App\Http\Requests\Travel\TravelGalleryCommentRequest;
use App\Http\Resources\Travel\TravelGalleryCommentResource;
use App\Models\GalleryComment;
use App\Models\GalleryCommentReaction;
use App\Models\GalleryMedia;
use App\Services\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

trait HandlesGalleryComments
{
    /**
     * Get comments, nested replies, and reactions for a gallery media item.
     */
    public function comments(string $id): JsonResponse
    {
        $media = GalleryMedia::find($id);

        if (!$media) {
            return $this->errorResponse('Gallery media not found.', 404);
        }

        $comments = GalleryComment::with(['user', 'reactions', 'replies'])
            ->where('gallery_media_id', $media->id)
            ->whereNull('parent_id')
            ->orderBy('created_at', 'desc')
            ->get();

        return $this->successResponse(
            TravelGalleryCommentResource::collection($comments),
            'Gallery media comments retrieved successfully.'
        );
    }

    /**
     * Store a comment or reply for a gallery media item.
     */
    public function storeComment(TravelGalleryCommentRequest $request, string $id): JsonResponse
    {
        $user = $request->user();
        if (!$user) {
            return $this->errorResponse('Unauthenticated. Please log in to comment.', 401);
        }

        $media = GalleryMedia::find($id);

        if (!$media) {
            return $this->errorResponse('Gallery media not found.', 404);
        }

        $validated = $request->validated();

        if (!empty($validated['parent_id'])) {
            $parentComment = GalleryComment::where('gallery_media_id', $media->id)
                ->find($validated['parent_id']);

            if (!$parentComment) {
                return $this->errorResponse('Parent comment not found for this media item.', 404);
            }
        }

        $comment = GalleryComment::create([
            'gallery_media_id' => $media->id,
            'user_id' => $user->id,
            'parent_id' => $validated['parent_id'] ?? null,
            'comment' => $validated['comment'],
        ]);

        $comment->load(['user', 'reactions', 'replies']);

        return $this->successResponse(
            new TravelGalleryCommentResource($comment),
            $comment->parent_id ? 'Reply posted successfully.' : 'Comment posted successfully.',
            201
        );
    }

    /**
     * Toggle or switch a like/dislike reaction on a gallery comment or reply.
     */
    public function reactComment(Request $request, string $commentId): JsonResponse
    {
        $user = $request->user();
        if (!$user) {
            return $this->errorResponse('Unauthenticated. Please log in to react to comments.', 401);
        }

        $validated = $request->validate([
            'reaction' => 'required|string|in:like,dislike',
        ]);

        $comment = GalleryComment::find($commentId);
        if (!$comment) {
            return $this->errorResponse('Comment not found.', 404);
        }

        $reactionType = $validated['reaction'];
        $existing = GalleryCommentReaction::where('gallery_comment_id', $comment->id)
            ->where('user_id', $user->id)
            ->first();

        if ($existing && $existing->reaction === $reactionType) {
            $existing->delete();
            $userReaction = null;
            $message = 'Reaction removed.';
        } elseif ($existing) {
            $existing->update(['reaction' => $reactionType]);
            $userReaction = $reactionType;
            $message = "Reaction updated to {$reactionType}.";
        } else {
            GalleryCommentReaction::create([
                'gallery_comment_id' => $comment->id,
                'user_id' => $user->id,
                'reaction' => $reactionType,
            ]);
            $userReaction = $reactionType;
            $message = "Comment {$reactionType}d.";
        }

        $likesCount = GalleryCommentReaction::where('gallery_comment_id', $comment->id)
            ->where('reaction', 'like')
            ->count();
        $dislikesCount = GalleryCommentReaction::where('gallery_comment_id', $comment->id)
            ->where('reaction', 'dislike')
            ->count();

        return $this->successResponse([
            'comment_id' => $comment->id,
            'likes_count' => $likesCount,
            'dislikes_count' => $dislikesCount,
            'user_reaction' => $userReaction,
            'is_liked' => $userReaction === 'like',
            'is_disliked' => $userReaction === 'dislike',
        ], $message);
    }

    /**
     * Delete own comment or reply (or Admin / Super Admin / Guide Editor override).
     */
    public function deleteComment(Request $request, string $commentId): JsonResponse
    {
        $user = $request->user();
        if (!$user) {
            return $this->errorResponse('Unauthenticated. Please log in.', 401);
        }

        $comment = GalleryComment::find($commentId);

        if (!$comment) {
            return $this->errorResponse('Comment not found.', 404);
        }

        if ($comment->user_id !== $user->id && !$user->canModerate()) {
            return $this->errorResponse('Unauthorized. You do not have permission to delete this comment.', 403);
        }

        $isModeration = $comment->user_id !== $user->id;
        $snapshot = $comment->only(['gallery_media_id', 'user_id', 'comment']);
        $comment->delete();

        // Users removing their own comments is not an admin action; moderators removing others' is.
        if ($isModeration) {
            AuditLogger::log(
                'gallery_comment_deleted',
                'GalleryComment',
                (int) $commentId,
                "Removed comment #{$commentId} by User#{$snapshot['user_id']} on gallery item #{$snapshot['gallery_media_id']}",
                $snapshot,
                null
            );
        }

        return $this->successResponse(null, 'Comment deleted successfully.');
    }
}
