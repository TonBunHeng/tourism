import { useState, useEffect, useCallback } from 'react';
import {
  X,
  Edit,
  MessageSquare,
  Send,
  ThumbsUp,
  ThumbsDown,
  CornerDownRight,
  Trash2
} from 'lucide-react';
import { useLanguage } from '../../i18n';
import { useAlert } from '../../context/AlertContext';
import galleryService from '../../services/galleryService';
import { resolveBackendHost } from '../../services/api';
import useRealtimeSync from '../../hooks/useRealtimeSync';
import { getYouTubeVideoId, getYouTubeEmbedUrl, getGallerySourceUrl } from '../../utils/galleryVideo';

const VIDEO_EXT_RE = /\.(mp4|webm|ogg|mov|m4v)(\?.*)?$/i;

function isVideoMedia(media) {
  if (!media) return false;
  if (String(media.type || '').toLowerCase() === 'video') return true;
  return VIDEO_EXT_RE.test(String(media.url || '').split('#')[0]);
}

function countAllComments(comments = []) {
  return comments.reduce(
    (sum, item) => sum + 1 + (Array.isArray(item.replies) ? countAllComments(item.replies) : 0),
    0
  );
}

function updateCommentReactionInTree(comments = [], commentId, patch) {
  return comments.map((item) => {
    const nextReplies = Array.isArray(item.replies)
      ? updateCommentReactionInTree(item.replies, commentId, patch)
      : item.replies;

    if (item.id === commentId) {
      return { ...item, ...patch, replies: nextReplies };
    }

    return nextReplies !== item.replies ? { ...item, replies: nextReplies } : item;
  });
}

export default function GalleryPreviewModal({ isOpen, media, onClose, onEdit }) {
  const { t } = useLanguage();
  const { showConfirm, showSuccess, showError } = useAlert();
  const [comments, setComments] = useState([]);
  const [newComment, setNewComment] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [replyTarget, setReplyTarget] = useState(null);
  const [replyText, setReplyText] = useState('');
  const [isSubmittingReply, setIsSubmittingReply] = useState(false);

  const loadComments = useCallback(() => {
    if (!isOpen || !media?.id) return;
    galleryService.getComments(media.id)
      .then((res) => {
        if (res?.success) {
          const list = res.data?.comments || res.data || [];
          setComments(Array.isArray(list) ? list : []);
        }
      })
      .catch(() => {});
  }, [isOpen, media?.id]);

  useEffect(() => {
    if (isOpen && media?.id) {
      setComments([]);
      setNewComment('');
      setReplyTarget(null);
      setReplyText('');
      loadComments();
    }
  }, [isOpen, media?.id, loadComments]);

  useRealtimeSync(loadComments, 15000, ['gallery_updated'], Boolean(isOpen && media?.id));

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    if (isOpen && media) {
      document.body.style.overflow = 'hidden';
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.body.style.overflow = 'unset';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, media, onClose]);

  if (!isOpen || !media) return null;

  const isVideo = isVideoMedia(media);
  const videoSrc = resolveBackendHost(media.stream_url || media.url || '', '8000');
  const youtubeId = getYouTubeVideoId(media.url);

  const handlePostComment = async (e) => {
    e.preventDefault();
    if (!newComment.trim()) return;
    setIsSubmitting(true);
    try {
      const res = await galleryService.postComment(media.id, { comment: newComment.trim() });
      if (res?.success) {
        setNewComment('');
        loadComments();
      }
    } catch (err) {
      showError(err?.message || t('gallery.updateFailedMsg', 'Failed to post comment.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePostReply = async (e) => {
    e.preventDefault();
    if (!replyText.trim() || !replyTarget) return;
    setIsSubmittingReply(true);
    try {
      const res = await galleryService.postComment(media.id, {
        comment: replyText.trim(),
        parent_id: replyTarget.id,
      });
      if (res?.success) {
        setReplyText('');
        setReplyTarget(null);
        loadComments();
      }
    } catch (err) {
      showError(err?.message || t('gallery.updateFailedMsg', 'Failed to post reply.'));
    } finally {
      setIsSubmittingReply(false);
    }
  };

  const handleReactComment = async (commentId, reaction) => {
    try {
      const res = await galleryService.reactComment(commentId, reaction);
      if (res?.success && res.data) {
        setComments((prev) =>
          updateCommentReactionInTree(prev, commentId, {
            likes_count: res.data.likes_count,
            dislikes_count: res.data.dislikes_count,
            user_reaction: res.data.user_reaction,
            is_liked: res.data.is_liked,
            is_disliked: res.data.is_disliked,
          })
        );
      }
    } catch (err) {
      showError(err?.message || 'Failed to react to comment.');
    }
  };

  const handleDeleteComment = async (commentId) => {
    const confirmed = await showConfirm({
      title: t('gallery.deleteCommentTitle', 'Delete Comment'),
      message: t('gallery.deleteCommentConfirm', 'Are you sure you want to delete this comment?'),
      confirmText: t('gallery.commentDeleteBtn', 'Delete'),
      type: 'danger',
    });
    if (!confirmed) return;

    try {
      await galleryService.deleteComment(commentId);
      showSuccess(t('gallery.commentDeletedSuccess', 'Comment deleted.'));
      loadComments();
    } catch (err) {
      showError(err?.message || 'Failed to delete comment.');
    }
  };

  const renderCommentItem = (c, depth = 0) => {
    const authorName = c.user?.name || c.user_name || 'Traveler';
    const isLiked = c.user_reaction === 'like' || c.is_liked;
    const isDisliked = c.user_reaction === 'dislike' || c.is_disliked;
    const isReplyingHere = replyTarget?.id === c.id;
    const replies = Array.isArray(c.replies) ? c.replies : [];

    return (
      <div
        key={c.id}
        className={`p-2.5 rounded-md border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] text-xs space-y-1.5 ${
          depth > 0
            ? 'bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)]/60'
            : 'bg-[var(--color-surface-hover-light)] dark:bg-[var(--color-surface-hover-dark)]/50'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="font-semibold text-[var(--color-text-primary-light)] dark:text-[var(--color-white)]">
            {authorName}
          </span>
          <div className="flex items-center gap-2">
            <span className="text-[10px] text-[var(--color-text-muted-light)] dark:text-[var(--color-text-secondary-dark)]">
              {c.created_at ? new Date(c.created_at).toLocaleDateString() : ''}
            </span>
            <button
              type="button"
              onClick={() => handleDeleteComment(c.id)}
              className="p-1 rounded text-[var(--color-danger-text)] dark:text-[var(--color-danger-dark-text)] hover:bg-[var(--color-danger-bg)] dark:hover:bg-[var(--color-danger-dark-bg)] transition-colors cursor-pointer"
              title={t('gallery.commentDeleteBtn', 'Delete')}
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        </div>

        <p className="text-xs text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] leading-relaxed">
          {c.comment || c.content}
        </p>

        <div className="flex items-center gap-3 pt-0.5 text-[11px] font-medium">
          <button
            type="button"
            onClick={() => handleReactComment(c.id, 'like')}
            className={`inline-flex items-center gap-1 transition cursor-pointer ${
              isLiked
                ? 'text-blue-600 dark:text-blue-400'
                : 'text-[var(--color-text-muted-light)] dark:text-[var(--color-text-secondary-dark)] hover:text-[var(--color-text-primary-light)] dark:hover:text-white'
            }`}
          >
            <ThumbsUp className="w-3.5 h-3.5" />
            <span>{c.likes_count || 0}</span>
          </button>

          <button
            type="button"
            onClick={() => handleReactComment(c.id, 'dislike')}
            className={`inline-flex items-center gap-1 transition cursor-pointer ${
              isDisliked
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-[var(--color-text-muted-light)] dark:text-[var(--color-text-secondary-dark)] hover:text-[var(--color-text-primary-light)] dark:hover:text-white'
            }`}
          >
            <ThumbsDown className="w-3.5 h-3.5" />
            <span>{c.dislikes_count || 0}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setReplyText('');
              setReplyTarget(isReplyingHere ? null : { id: c.id, authorName });
            }}
            className={`inline-flex items-center gap-1 transition cursor-pointer ${
              isReplyingHere
                ? 'text-blue-600 dark:text-blue-400'
                : 'text-[var(--color-text-muted-light)] dark:text-[var(--color-text-secondary-dark)] hover:text-[var(--color-text-primary-light)] dark:hover:text-white'
            }`}
          >
            <CornerDownRight className="w-3.5 h-3.5" />
            <span>{t('gallery.replyBtn', 'Reply')}</span>
          </button>
        </div>

        {isReplyingHere && (
          <form onSubmit={handlePostReply} className="flex items-center gap-1.5 pt-1">
            <input
              type="text"
              autoFocus
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              placeholder={t('gallery.replyToPlaceholder', 'Reply to {name}...').replace('{name}', authorName)}
              className="flex-1 px-2.5 py-1.5 rounded-md bg-[var(--color-bg-light)] dark:bg-[var(--color-bg-dark)] border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] text-xs text-[var(--color-text-primary-light)] dark:text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
            <button
              type="submit"
              disabled={isSubmittingReply || !replyText.trim()}
              className="p-1.5 rounded-md bg-[#003E83] hover:bg-[#002e62] disabled:opacity-50 text-white transition cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setReplyTarget(null);
                setReplyText('');
              }}
              className="p-1.5 rounded-md border border-gray-300 dark:border-zinc-700 text-gray-600 dark:text-zinc-300 hover:bg-gray-100 dark:hover:bg-zinc-800 transition cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </form>
        )}

        {replies.length > 0 && (
          <div className={`${depth < 2 ? 'ml-3 pl-2.5 border-l border-gray-200 dark:border-zinc-700' : ''} space-y-2 pt-1.5`}>
            {replies.map((reply) => renderCommentItem(reply, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  const getTypeLabel = (type) => {
    if (type === 'video') return t('gallery.typeVideo', 'Video');
    return t('gallery.typeImage', 'Image');
  };

  const getStatusLabel = (status) => {
    if (status === 'Published') return t('gallery.statusPublished', 'Published');
    if (status === 'Draft') return t('gallery.statusDraft', 'Draft');
    return status;
  };

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-alert-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="bg-[var(--color-white)] dark:bg-[var(--color-bg-dark-modal)] text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] rounded-md max-w-lg w-full shadow-2xl border border-gray-200 dark:border-zinc-800 overflow-hidden animate-alert-popup flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 dark:border-zinc-800 shrink-0">
          <div>
            <h3 className="text-base font-bold text-gray-900 dark:text-zinc-100">
              {t('gallery.previewTitle', 'Media Preview')}
            </h3>
            <p className="text-xs text-gray-500 dark:text-zinc-400">
              {t('gallery.idLabel', 'ID: #{id}').replace('{id}', media.id)}
            </p>
          </div>
        </div>

        {/* Modal Content */}
        <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
          {media.url && (
            <div className="w-full h-56 rounded-md overflow-hidden border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] shadow-sm bg-black flex items-center justify-center">
              {isVideo && youtubeId ? (
                <iframe
                  src={getYouTubeEmbedUrl(youtubeId)}
                  title={media.title}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  allowFullScreen
                  className="w-full h-full bg-black"
                />
              ) : isVideo ? (
                <video
                  key={videoSrc}
                  src={videoSrc}
                  controls
                  playsInline
                  preload="auto"
                  className="w-full h-full object-contain bg-black"
                >
                  <source src={videoSrc} type="video/mp4" />
                  {t('gallery.videoNotSupported', 'Your browser does not support playing this video.')}
                </video>
              ) : (
                <img
                  src={media.url}
                  alt={media.title}
                  className="w-full h-full object-cover"
                />
              )}
            </div>
          )}

          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)]">
              {t('gallery.labelTitle', 'Title')}
            </span>
            <p className="text-base font-semibold text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] mt-1">{media.title}</p>
            {getGallerySourceUrl(media.url) && (
              <a
                href={getGallerySourceUrl(media.url)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-block mt-1 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline"
              >
                Media source and credits
              </a>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="bg-[var(--color-surface-hover-light)] dark:bg-[var(--color-surface-hover-dark)]/50 p-3.5 rounded-md border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)]">
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)]">
                {t('gallery.labelCategoryType', 'Category & Type')}
              </span>
              <p className="text-sm font-medium text-[var(--color-info-text)] dark:text-[var(--color-info-dark-text)] mt-1">
                {media.category} · <span className="capitalize font-semibold">{getTypeLabel(media.type)}</span>
              </p>
            </div>
            <div className="bg-[var(--color-surface-hover-light)] dark:bg-[var(--color-surface-hover-dark)]/50 p-3.5 rounded-md border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)]">
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)]">
                {t('gallery.labelStatus', 'Status')}
              </span>
              <p className="text-sm font-medium text-[var(--color-success-text)] dark:text-[var(--color-success-dark-text)] mt-1">
                {getStatusLabel(media.status)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="bg-[var(--color-surface-hover-light)] dark:bg-[var(--color-surface-hover-dark)]/50 p-3.5 rounded-md border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)]">
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)]">
                {t('gallery.labelDimensionsSize', 'Dimensions & Size')}
              </span>
              <p className="text-sm font-medium text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] mt-1">{media.dimensions || '1920x1080'}</p>
              <p className="text-xs text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mt-0.5">{media.size || media.file_size || '2.4 MB'}</p>
            </div>
            <div className="bg-[var(--color-surface-hover-light)] dark:bg-[var(--color-surface-hover-dark)]/50 p-3.5 rounded-md border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)]">
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)]">
                {t('gallery.labelEngagement', 'Engagement')}
              </span>
              <p className="text-sm font-medium text-[var(--color-warning-text)] dark:text-[var(--color-warning-dark-text)] mt-1">
                {t('gallery.engagementSummary', '{views} views · {likes} likes')
                  .replace('{views}', (media.views || 0).toLocaleString())
                  .replace('{likes}', (media.likes || 0).toLocaleString())}
              </p>
            </div>
          </div>

          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] block mb-1.5">
              {t('gallery.labelTags', 'Tags')}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {media.tags?.map((tag, idx) => (
                <span key={idx} className="px-2.5 py-1 bg-[var(--color-neutral-badge-bg)] dark:bg-[var(--color-bg-dark)] text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] rounded-md text-xs border border-[var(--color-neutral-badge-border)] dark:border-[var(--color-border-dark)]">
                  #{tag}
                </span>
              ))}
            </div>
          </div>

          {/* Comments, Replies & Reactions Section */}
          <div className="pt-4 border-t border-gray-200 dark:border-zinc-800 space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)]">
              <MessageSquare className="w-3.5 h-3.5" />
              <span>
                {t('gallery.commentsTitle', 'Traveler Comments ({count})').replace('{count}', countAllComments(comments))}
              </span>
            </div>

            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {comments.length === 0 ? (
                <p className="text-xs text-[var(--color-text-muted-light)] dark:text-[var(--color-text-secondary-dark)] italic">
                  {t('gallery.noCommentsYet', 'No comments yet.')}
                </p>
              ) : (
                comments.map((c) => renderCommentItem(c))
              )}
            </div>

            <form onSubmit={handlePostComment} className="flex items-center gap-2 pt-1">
              <input
                type="text"
                value={newComment}
                onChange={(e) => setNewComment(e.target.value)}
                placeholder={t('gallery.commentPlaceholder', 'Add a comment...')}
                className="flex-1 px-3 py-2 rounded-md bg-[var(--color-bg-light)] dark:bg-[var(--color-bg-dark)] border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] text-xs text-[var(--color-text-primary-light)] dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--color-input)]"
              />
              <button
                type="submit"
                disabled={isSubmitting || !newComment.trim()}
                className="p-2 rounded-md bg-[#003E83] hover:bg-[#002e62] disabled:opacity-50 text-white transition cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-between gap-3 px-6 py-4 border-t border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] bg-[var(--color-white)] dark:bg-[var(--color-bg-dark-modal)]">
          <button
            type="button"
            onClick={() => {
              const item = media;
              onClose?.();
              onEdit?.(item);
            }}
            className="py-2 px-4 rounded-md bg-[#003E83] hover:bg-[#002e62] text-white font-medium text-xs sm:text-sm transition-colors flex items-center gap-2 cursor-pointer"
          >
            <Edit className="w-4 h-4" />
            {t('gallery.editMediaBtn', 'Edit Media')}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="py-2 px-4 rounded-md border border-gray-300 dark:border-zinc-700 hover:bg-gray-50 dark:hover:bg-zinc-800 text-gray-700 dark:text-zinc-200 font-medium text-xs sm:text-sm transition-colors cursor-pointer"
          >
            {t('gallery.closeBtn', 'Close')}
          </button>
        </div>
      </div>
    </div>
  );
}
