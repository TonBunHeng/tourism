import { useState, useEffect, useCallback } from 'react';
import { 
  Images, 
  Heart, 
  Eye, 
  MapPin, 
  X,
  MessageSquare,
  Send,
  Play,
  Video,
  ThumbsUp,
  ThumbsDown,
  CornerDownRight
} from 'lucide-react';
import travelService from '../../services/travelService';
import { resolveBackendHost } from '../../services/api';
import { useAlert } from '../../context/AlertContext';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import EmptyState from '../../components/common/EmptyState';
import Pagination from '../../components/common/Pagination';
import ModalPortal from '../../components/common/ModalPortal';
import useRealtimeSync from '../../hooks/useRealtimeSync';
import { getYouTubeVideoId, getYouTubeEmbedUrl, getYouTubeThumbnailUrl, getGallerySourceUrl } from '../../utils/galleryVideo';

const ITEMS_PER_PAGE = 9;
const VIDEO_EXT_RE = /\.(mp4|webm|ogg|mov|m4v)(\?.*)?$/i;

function isVideoItem(item) {
  if (!item) return false;
  const mediaType = String(item.type || item.media_type || '').toLowerCase();
  if (mediaType === 'video') return true;
  const rawUrl = String(item.media_url || item.url || item.image || '').split('#')[0];
  return VIDEO_EXT_RE.test(rawUrl);
}

function getMediaUrl(item) {
  const raw = item?.media_url || item?.url || item?.image || '';
  return raw ? resolveBackendHost(raw, '8000') : '';
}

function getStreamMediaUrl(item) {
  const raw = item?.stream_url || item?.media_url || item?.url || item?.image || '';
  return raw ? resolveBackendHost(raw, '8000') : '';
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
      return {
        ...item,
        ...patch,
        replies: nextReplies,
      };
    }

    return nextReplies !== item.replies ? { ...item, replies: nextReplies } : item;
  });
}

export default function Galleries() {
  const { showSuccess, showError } = useAlert();
  const [galleries, setGalleries] = useState([]);
  const [activePhoto, setActivePhoto] = useState(null);
  const [videoError, setVideoError] = useState(false);
  const [photoComments, setPhotoComments] = useState([]);
  const [newComment, setNewComment] = useState('');
  const [isSubmittingComment, setIsSubmittingComment] = useState(false);
  const [replyTarget, setReplyTarget] = useState(null);
  const [replyText, setReplyText] = useState('');
  const [isSubmittingReply, setIsSubmittingReply] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [pagination, setPagination] = useState({ current_page: 1, last_page: 1, total: 0, per_page: 9 });
  const [isLoading, setIsLoading] = useState(true);

  const loadGalleries = useCallback((isSilent = false) => {
    if (!isSilent) setIsLoading(true);
    travelService.getGalleries({ page: currentPage, per_page: ITEMS_PER_PAGE })
      .then((res) => {
        if (res?.success) {
          const raw = res.data?.galleries || res.data?.data || res.data || [];
          const nextList = Array.isArray(raw) ? raw : [];
          setGalleries(nextList);
          setActivePhoto((prev) => {
            if (!prev) return prev;
            const updated = nextList.find((item) => item.id === prev.id);
            return updated || prev;
          });
          setPagination({
            current_page: res.meta?.current_page || currentPage,
            last_page: res.meta?.last_page || 1,
            total: res.meta?.total || 0,
            per_page: res.meta?.per_page || ITEMS_PER_PAGE,
          });
        } else if (!isSilent) {
          setGalleries([]);
        }
      })
      .catch((err) => {
        console.error('Failed to load gallery from API:', err);
        if (!isSilent) setGalleries([]);
      })
      .finally(() => {
        if (!isSilent) setIsLoading(false);
      });
  }, [currentPage]);

  useEffect(() => {
    loadGalleries(false);
  }, [loadGalleries]);

  useRealtimeSync(
    () => {
      loadGalleries(true);
      if (activePhoto?.id) {
        travelService.getGalleryComments(activePhoto.id).then((res) => {
          if (res?.success) {
            const cList = res.data?.comments || res.data || [];
            setPhotoComments(Array.isArray(cList) ? cList : []);
          }
        }).catch(() => {});
      }
    },
    15000,
    ['gallery_updated']
  );

  const handleToggleLike = async (photoId, e) => {
    if (e) e.stopPropagation();
    try {
      const res = await travelService.likeGallery(photoId);
      const applyLikeUpdate = (item) => {
        if (!item || item.id !== photoId) return item;
        const wasLiked = Boolean(item.is_liked);
        const nextLiked = res?.data?.is_liked ?? !wasLiked;
        const nextCount =
          typeof res?.data?.likes_count === 'number'
            ? res.data.likes_count
            : Math.max(0, (item.likes_count || 0) + (wasLiked ? -1 : 1));
        return {
          ...item,
          is_liked: nextLiked,
          likes_count: nextCount,
        };
      };

      setGalleries((prev) => prev.map(applyLikeUpdate));
      setActivePhoto((prev) => applyLikeUpdate(prev));
    } catch {
      showError('Unable to save your like. Please sign in and try again.');
    }
  };

  const handleOpenPhoto = (photo) => {
    // Pause any hovered grid preview videos so they don't compete for bandwidth
    if (typeof document !== 'undefined') {
      document.querySelectorAll('video[data-gallery-card="true"]').forEach((vid) => {
        try {
          vid.pause();
        } catch {
          // ignore
        }
      });
    }
    setVideoError(false);
    setActivePhoto(photo);
    setPhotoComments([]);
    setNewComment('');
    setReplyTarget(null);
    setReplyText('');

    // Register real view in database
    travelService.recordGalleryView(photo.id).catch(() => {});

    // Load comments
    travelService.getGalleryComments(photo.id).then((res) => {
      if (res?.success) {
        const cList = res.data?.comments || res.data || [];
        setPhotoComments(Array.isArray(cList) ? cList : []);
      }
    }).catch(() => {});
  };

  const handlePostComment = async (e) => {
    e.preventDefault();
    if (!newComment.trim() || !activePhoto) return;

    setIsSubmittingComment(true);
    try {
      const res = await travelService.postGalleryComment(activePhoto.id, { comment: newComment.trim() });
      if (res?.success) {
        showSuccess('Comment posted!');
        setNewComment('');
        travelService.getGalleryComments(activePhoto.id).then((r) => {
          if (r?.success) {
            const list = r.data?.comments || r.data || [];
            setPhotoComments(Array.isArray(list) ? list : []);
          }
        });
      }
    } catch {
      showError('Please sign in to post comments.');
    } finally {
      setIsSubmittingComment(false);
    }
  };

  const handlePostReply = async (e) => {
    e.preventDefault();
    if (!replyText.trim() || !activePhoto || !replyTarget) return;

    setIsSubmittingReply(true);
    try {
      const res = await travelService.postGalleryComment(activePhoto.id, {
        comment: replyText.trim(),
        parent_id: replyTarget.id,
      });
      if (res?.success) {
        setReplyText('');
        setReplyTarget(null);
        const r = await travelService.getGalleryComments(activePhoto.id);
        if (r?.success) {
          const list = r.data?.comments || r.data || [];
          setPhotoComments(Array.isArray(list) ? list : []);
        }
      }
    } catch {
      showError('Please sign in to reply to comments.');
    } finally {
      setIsSubmittingReply(false);
    }
  };

  const handleReactComment = async (commentId, reaction) => {
    try {
      const res = await travelService.reactGalleryComment(commentId, reaction);
      if (res?.success && res.data) {
        setPhotoComments((prev) =>
          updateCommentReactionInTree(prev, commentId, {
            likes_count: res.data.likes_count,
            dislikes_count: res.data.dislikes_count,
            user_reaction: res.data.user_reaction,
            is_liked: res.data.is_liked,
            is_disliked: res.data.is_disliked,
          })
        );
      }
    } catch {
      showError('Please sign in to react to comments.');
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
        className={`p-2.5 rounded-md border text-[11px] space-y-1.5 ${
          depth > 0
            ? 'bg-slate-50/80 dark:bg-zinc-800/60 border-slate-200/80 dark:border-zinc-800'
            : 'bg-slate-50 dark:bg-zinc-800/80 border-slate-200 dark:border-zinc-700/80'
        }`}
      >
        <div className="flex items-center justify-between text-slate-500 dark:text-zinc-400 font-bold">
          <span>{authorName}</span>
          <span className="text-[10px] font-medium">
            {c.created_at ? new Date(c.created_at).toLocaleDateString() : ''}
          </span>
        </div>

        <p className="text-slate-800 dark:text-zinc-200 leading-relaxed">{c.comment || c.content}</p>

        <div className="flex items-center gap-3 pt-0.5 text-[10px] font-semibold">
          <button
            type="button"
            onClick={() => handleReactComment(c.id, 'like')}
            className={`inline-flex items-center gap-1 transition cursor-pointer ${
              isLiked ? 'text-blue-600 dark:text-blue-400' : 'text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200'
            }`}
            title="Like comment"
          >
            <ThumbsUp size={12} className={isLiked ? 'fill-blue-500/20 dark:fill-blue-400/25' : ''} />
            <span>{c.likes_count || 0}</span>
          </button>

          <button
            type="button"
            onClick={() => handleReactComment(c.id, 'dislike')}
            className={`inline-flex items-center gap-1 transition cursor-pointer ${
              isDisliked ? 'text-rose-600 dark:text-rose-400' : 'text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200'
            }`}
            title="Dislike comment"
          >
            <ThumbsDown size={12} className={isDisliked ? 'fill-rose-500/20 dark:fill-rose-400/25' : ''} />
            <span>{c.dislikes_count || 0}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setReplyText('');
              setReplyTarget(isReplyingHere ? null : { id: c.id, authorName });
            }}
            className={`inline-flex items-center gap-1 transition cursor-pointer ${
              isReplyingHere ? 'text-[#002D62] dark:text-blue-400' : 'text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200'
            }`}
          >
            <CornerDownRight size={12} />
            <span>Reply</span>
          </button>
        </div>

        {isReplyingHere && (
          <form onSubmit={handlePostReply} className="flex items-center gap-1.5 pt-1.5">
            <input
              type="text"
              autoFocus
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              placeholder={`Reply to ${authorName}...`}
              className="flex-1 px-2.5 py-1.5 rounded-md bg-white dark:bg-zinc-950 border border-slate-300 dark:border-zinc-700 text-[11px] text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-500 focus:outline-none focus:ring-1 focus:ring-[#002D62] dark:focus:ring-blue-500"
            />
            <button
              type="submit"
              disabled={isSubmittingReply || !replyText.trim()}
              className="p-1.5 rounded-md bg-[#002D62] hover:bg-[#001f44] dark:bg-blue-600 dark:hover:bg-blue-700 disabled:opacity-50 text-white transition cursor-pointer"
              title="Send reply"
            >
              <Send size={12} />
            </button>
            <button
              type="button"
              onClick={() => {
                setReplyTarget(null);
                setReplyText('');
              }}
              className="p-1.5 rounded-md bg-slate-200 hover:bg-slate-300 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-300 transition cursor-pointer"
              title="Cancel reply"
            >
              <X size={12} />
            </button>
          </form>
        )}

        {replies.length > 0 && (
          <div className={`${depth < 2 ? 'ml-2.5 pl-2.5 border-l border-slate-200 dark:border-zinc-700' : ''} space-y-2 pt-1.5`}>
            {replies.map((reply) => renderCommentItem(reply, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  const totalPages = pagination.last_page;
  const paginatedGalleries = galleries;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10">
      {/* Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="text-xs font-semibold text-[#002D62] dark:text-blue-400 uppercase tracking-wider mb-1">
            Media & Photography
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
            Photo & Media Gallery
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-zinc-400 mt-1">
            Browse published photos and media uploaded to the database.
          </p>
        </div>
      </div>

      {/* Gallery Grid */}
      {isLoading ? (
        <LoadingSpinner text="Retrieving gallery photos from database..." />
      ) : galleries.length === 0 ? (
        <EmptyState
          icon={Images}
          title="No gallery media found in database"
          description="There are currently no published photos available in the gallery database."
        />
      ) : (
        <div className="space-y-8">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {paginatedGalleries.map((photo) => {
              const photoUrl = getMediaUrl(photo);
              const isVideo = isVideoItem(photo);
              const youtubeId = getYouTubeVideoId(photoUrl);
              return (
                <div
                  key={photo.id}
                  onClick={() => handleOpenPhoto(photo)}
                  onMouseEnter={(e) => {
                    if (!isVideo) return;
                    const vid = e.currentTarget.querySelector('video');
                    vid?.play().catch(() => {});
                  }}
                  onMouseLeave={(e) => {
                    if (!isVideo) return;
                    const vid = e.currentTarget.querySelector('video');
                    if (vid) {
                      vid.pause();
                      vid.currentTime = 0;
                    }
                  }}
                  className="group relative h-80 rounded-md overflow-hidden bg-slate-100 dark:bg-zinc-800 border border-slate-200/80 dark:border-zinc-800 shadow-xs hover:shadow-2xl transition-all duration-300 cursor-pointer"
                >
                  {photoUrl ? (
                    isVideo && youtubeId ? (
                      <img
                        src={getYouTubeThumbnailUrl(youtubeId)}
                        alt={photo.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                    ) : isVideo ? (
                      <video
                        key={photoUrl}
                        data-gallery-card="true"
                        src={getStreamMediaUrl(photo)}
                        muted
                        playsInline
                        loop
                        preload="none"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500 pointer-events-none bg-slate-900"
                      />
                    ) : (
                      <img
                        src={photoUrl}
                        alt={photo.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                    )
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-slate-400">
                      {isVideo ? <Video size={32} /> : <Images size={32} />}
                    </div>
                  )}

                  {isVideo && photoUrl && (
                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-10">
                      <div className="w-12 h-12 rounded-full bg-black/55 backdrop-blur-md border border-white/25 flex items-center justify-center text-white shadow-lg group-hover:scale-110 group-hover:opacity-0 transition-all duration-300">
                        <Play size={20} className="fill-white ml-0.5" />
                      </div>
                    </div>
                  )}

                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent opacity-80 group-hover:opacity-95 transition-opacity pointer-events-none" />

                  {/* Top Badges */}
                  <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 z-10">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {photo.category && (
                        <span className="px-2.5 py-1 rounded-full bg-black/60 backdrop-blur-md text-white text-[10px] font-bold truncate">
                          {photo.category}
                        </span>
                      )}
                      {isVideo && (
                        <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-blue-600/85 backdrop-blur-md text-white text-[10px] font-bold shrink-0">
                          <Video size={11} />
                          <span>Video</span>
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={(e) => handleToggleLike(photo.id, e)}
                      className={`p-2 rounded-full backdrop-blur-md transition cursor-pointer ${
                        photo.is_liked ? 'bg-rose-500 text-white' : 'bg-black/50 text-white hover:bg-rose-500'
                      }`}
                    >
                      <Heart size={14} className={photo.is_liked ? 'fill-white' : ''} />
                    </button>
                  </div>

                  {/* Bottom Details */}
                  <div className="absolute bottom-4 left-4 right-4 text-white space-y-1.5">
                    <h3 className="font-extrabold text-base drop-shadow-sm line-clamp-1">
                      {photo.title}
                    </h3>

                    {photo.place && (
                      <div className="flex items-center gap-1 text-xs text-white/80">
                        <MapPin size={12} className="text-rose-400 shrink-0" />
                        <span className="truncate">{photo.place}</span>
                      </div>
                    )}

                    <div className="flex items-center justify-between pt-1 text-[11px] text-white/70">
                      <span>{photo.photographer ? `By ${photo.photographer}` : 'AngkorVerses'}</span>
                      <div className="flex items-center gap-2.5">
                        <span className={`flex items-center gap-1 font-semibold ${photo.is_liked ? 'text-rose-400' : ''}`}>
                          <Heart size={12} className={photo.is_liked ? 'fill-rose-500 text-rose-500' : ''} /> {photo.likes_count || 0}
                        </span>
                        <span className="flex items-center gap-1 font-semibold">
                          <Eye size={12} /> {photo.views_count || 0}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Pagination */}
          <Pagination
            currentPage={currentPage}
            lastPage={totalPages}
            total={pagination.total}
            perPage={pagination.per_page}
            onPageChange={(page) => {
              setCurrentPage(page);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        </div>
      )}

      {/* Lightbox Modal */}
      {activePhoto && (
        <ModalPortal onClose={() => setActivePhoto(null)}>
          <div
            onClick={() => setActivePhoto(null)}
            className="fixed inset-0 z-[9990] flex items-center justify-center p-4 bg-black/60 dark:bg-black/85 backdrop-blur-sm animate-alert-backdrop"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative max-w-4xl w-full bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-md overflow-hidden shadow-2xl flex flex-col md:flex-row animate-alert-popup"
            >
              <div className="flex-1 p-4 sm:p-5 flex items-center justify-center bg-slate-50 dark:bg-zinc-950">
                {(() => {
                  const activeUrl = getMediaUrl(activePhoto);
                  const activeStreamUrl = getStreamMediaUrl(activePhoto);
                  const activeIsVideo = isVideoItem(activePhoto);
                  const youtubeId = getYouTubeVideoId(activeUrl);
                  if (!activeUrl) {
                    return (
                      <div className="w-full aspect-video rounded-md bg-slate-200/70 dark:bg-zinc-900 flex items-center justify-center text-slate-400 dark:text-zinc-500">
                        {activeIsVideo ? <Video size={40} /> : <Images size={40} />}
                      </div>
                    );
                  }
                  if (activeIsVideo && youtubeId) {
                    return (
                      <iframe
                        key={youtubeId}
                        src={getYouTubeEmbedUrl(youtubeId)}
                        title={activePhoto.title}
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                        allowFullScreen
                        className="w-full aspect-video max-h-[70vh] rounded-md bg-zinc-900 shadow-xs"
                      />
                    );
                  }
                  if (activeIsVideo && videoError) {
                    return (
                      <div className="w-full aspect-video rounded-md bg-slate-200/70 dark:bg-zinc-900 flex flex-col items-center justify-center text-center p-6 space-y-3">
                        <Video size={36} className="text-slate-400 dark:text-zinc-500" />
                        <div className="space-y-1">
                          <p className="text-xs sm:text-sm font-semibold text-slate-700 dark:text-zinc-200">
                            Unable to play this video directly in the browser.
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                            The video codec or external source may not be supported by this browser.
                          </p>
                        </div>
                        <a
                          href={activeStreamUrl || activeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-4 py-2 rounded-md bg-[#002D62] hover:bg-[#001f44] text-white text-xs font-semibold transition"
                        >
                          Open Video File
                        </a>
                      </div>
                    );
                  }
                  return activeIsVideo ? (
                    <video
                      key={activeStreamUrl}
                      src={activeStreamUrl}
                      controls
                      autoPlay
                      playsInline
                      preload="auto"
                      onError={() => setVideoError(true)}
                      className="w-full aspect-video max-h-[70vh] rounded-md object-contain bg-zinc-900 shadow-xs"
                    >
                      Your browser does not support playing this video.
                    </video>
                  ) : (
                    <img
                      src={activeUrl}
                      alt={activePhoto.title}
                      className="max-h-[65vh] md:max-h-[75vh] w-full rounded-md object-contain"
                    />
                  );
                })()}
              </div>

              <div className="w-full md:w-96 p-6 flex flex-col justify-between text-slate-900 dark:text-white border-t md:border-t-0 md:border-l border-slate-200 dark:border-zinc-800 space-y-4 max-h-[80vh] overflow-y-auto">
                <div className="space-y-4">
                  <div className="space-y-2">
                    <h3 className="text-lg font-black leading-snug text-slate-900 dark:text-white">
                      {activePhoto.title}
                    </h3>
                    {activePhoto.place && (
                      <div className="text-xs text-rose-600 dark:text-rose-400 font-medium flex items-center gap-1">
                        <MapPin size={12} />
                        <span>{activePhoto.place}</span>
                      </div>
                    )}
                    {activePhoto.description && (
                      <p className="text-xs text-slate-600 dark:text-zinc-300 leading-relaxed">
                        {activePhoto.description}
                      </p>
                    )}
                    {getGallerySourceUrl(getMediaUrl(activePhoto)) && (
                      <a
                        href={getGallerySourceUrl(getMediaUrl(activePhoto))}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-block text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline"
                      >
                        Media source and credits
                      </a>
                    )}
                  </div>

                  {/* Comments Section */}
                  <div className="pt-3 border-t border-slate-200 dark:border-zinc-800 space-y-3">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-zinc-300">
                      <MessageSquare size={14} />
                      <span>Traveler Comments ({countAllComments(photoComments)})</span>
                    </div>

                    <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                      {photoComments.length === 0 ? (
                        <p className="text-[11px] text-slate-400 dark:text-zinc-500 italic">No comments yet. Share your thoughts!</p>
                      ) : (
                        photoComments.map((c) => renderCommentItem(c))
                      )}
                    </div>

                    {/* Comment Form */}
                    <form onSubmit={handlePostComment} className="flex gap-2 pt-1">
                      <input
                        type="text"
                        value={newComment}
                        onChange={(e) => setNewComment(e.target.value)}
                        placeholder="Add a comment..."
                        className="flex-1 px-3 py-1.5 rounded-md bg-slate-50 dark:bg-zinc-800/80 border border-slate-200 dark:border-zinc-700 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-500 focus:outline-none focus:ring-1 focus:ring-[#002D62] dark:focus:ring-blue-500"
                      />
                      <button
                        type="submit"
                        disabled={isSubmittingComment || !newComment.trim()}
                        className="p-2 rounded-md bg-[#002D62] hover:bg-[#001f44] dark:bg-blue-600 dark:hover:bg-blue-700 disabled:opacity-50 text-white transition cursor-pointer"
                      >
                        <Send size={14} />
                      </button>
                    </form>
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-200 dark:border-zinc-800 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={(e) => handleToggleLike(activePhoto.id, e)}
                    className={`flex items-center gap-2 px-4 py-2 rounded-md text-xs font-bold transition cursor-pointer ${
                      activePhoto.is_liked
                        ? 'bg-rose-600 hover:bg-rose-700 text-white'
                        : 'bg-slate-100 hover:bg-slate-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-slate-700 dark:text-white border border-slate-200 dark:border-zinc-700'
                    }`}
                  >
                    <Heart size={14} className={activePhoto.is_liked ? 'fill-white' : ''} />
                    <span>{activePhoto.likes_count || 0} Likes</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActivePhoto(null)}
                    className="px-4 py-2 rounded-md border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:bg-slate-50 dark:hover:bg-zinc-700 text-xs font-bold text-slate-700 dark:text-zinc-200 transition cursor-pointer shadow-2xs"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
}
