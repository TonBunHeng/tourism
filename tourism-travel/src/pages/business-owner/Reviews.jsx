import { useState, useEffect, useCallback, useMemo } from 'react';
import { useOutletContext } from 'react-router-dom';
import {
  Star,
  Reply,
  CheckCircle2,
  Building2,
  MessageSquare,
  Search,
  ChevronDown,
  X
} from 'lucide-react';
import businessOwnerService from '../../services/businessOwnerService';
import { useAlert } from '../../context/AlertContext';
import { useSearch } from '../../context/SearchContext';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import EmptyState from '../../components/common/EmptyState';
import ModalPortal from '../../components/common/ModalPortal';
import TableActionGroup from '../../components/common/TableActionGroup';
import useRealtimeSync from '../../hooks/useRealtimeSync';
import realtimeHub from '../../utils/realtimeHub';

export default function BusinessReviews() {
  const { selectedBusiness } = useOutletContext();
  const { showSuccess, showError } = useAlert();
  const { searchTerm } = useSearch();

  const [reviews, setReviews] = useState([]);
  const [localSearch, setLocalSearch] = useState('');
  const [selectedRating, setSelectedRating] = useState('all');
  const [isLoading, setIsLoading] = useState(false);

  const activeSearch = searchTerm || localSearch;

  // Reply Modal
  const [replyingReview, setReplyingReview] = useState(null);
  const [replyText, setReplyText] = useState('');
  const [isSubmittingReply, setIsSubmittingReply] = useState(false);

  const fetchReviews = useCallback((isSilent = false) => {
    if (!selectedBusiness?.id) return;
    if (!isSilent) setIsLoading(true);

    businessOwnerService
      .getReviews(selectedBusiness.id)
      .then((res) => {
        if (res?.success) {
          const list = res.data?.reviews || res.data || [];
          setReviews(Array.isArray(list) ? list : []);
        }
      })
      .catch((err) => {
        console.warn('Failed to load reviews:', err);
      })
      .finally(() => {
        if (!isSilent) setIsLoading(false);
      });
  }, [selectedBusiness]);

  useEffect(() => {
    fetchReviews();
  }, [fetchReviews]);

  // Real-Time Background Synchronization
  useRealtimeSync(
    () => fetchReviews(true),
    6000,
    ['review_updated', 'notification_received']
  );

  const handleOpenReply = (rev) => {
    setReplyingReview(rev);
    setReplyText(rev.owner_reply || rev.reply || '');
  };

  const handleSendReply = async (e) => {
    e.preventDefault();
    if (!replyText.trim() || !replyingReview) return;

    setIsSubmittingReply(true);
    try {
      const res = await businessOwnerService.replyReview(selectedBusiness.id, replyingReview.id, replyText.trim());
      if (res?.success) {
        showSuccess('Your official reply has been published to this review.');
        setReplyingReview(null);
        setReplyText('');
        fetchReviews();
      }
    } catch (err) {
      showError(err.message || 'Failed to submit reply.');
    } finally {
      setIsSubmittingReply(false);
    }
  };

  const filteredReviews = useMemo(() => {
    return reviews.filter((r) => {
      const matchesRating = selectedRating === 'all' || String(r.rating) === String(selectedRating);
      const q = (activeSearch || '').toLowerCase();
      const matchesSearch =
        !q ||
        r.user?.name?.toLowerCase().includes(q) ||
        r.comment?.toLowerCase().includes(q) ||
        r.title?.toLowerCase().includes(q);
      return matchesRating && matchesSearch;
    });
  }, [reviews, selectedRating, activeSearch]);

  const resetReviewFilters = () => {
    setLocalSearch('');
    setSelectedRating('all');
  };

  const averageRating =
    reviews.length > 0
      ? (reviews.reduce((acc, r) => acc + (Number(r.rating) || 5), 0) / reviews.length).toFixed(1)
      : '5.0';

  if (!selectedBusiness) {
    return (
      <EmptyState
        icon={Building2}
        title="No business selected"
        description="Select a business to view customer reviews."
      />
    );
  }

  return (
    <div className="flex flex-col">
      {/* Header Section (matching tourism-admin) */}
      <div className="mb-6 md:mb-8">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white tracking-tight">
              Ratings & Reviews
            </h1>
            <p className="text-xs sm:text-sm text-gray-500 dark:text-zinc-400 mt-1">
              Monitor guest satisfaction, track ratings, and provide official business responses for {selectedBusiness.name}.
            </p>
          </div>
        </div>
      </div>

      {/* Rating Summary Card */}
      <div className="p-4 sm:p-5 rounded-md bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 shadow-xs mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="text-3xl sm:text-4xl font-extrabold text-gray-900 dark:text-white">
            {averageRating}
          </div>
          <div>
            <div className="flex items-center gap-1 text-amber-400">
              {[1, 2, 3, 4, 5].map((s) => (
                <Star key={s} size={16} className="fill-amber-400" />
              ))}
            </div>
            <div className="text-xs text-gray-500 dark:text-zinc-400 mt-0.5">
              Based on {reviews.length} customer reviews recorded
            </div>
          </div>
        </div>

        {/* Rating Quick Filter Pills */}
        <div className="flex flex-wrap items-center gap-1.5 text-xs font-medium">
          {['all', '5', '4', '3', '2', '1'].map((star) => (
            <button
              key={star}
              type="button"
              onClick={() => setSelectedRating(star)}
              className={`px-3 py-1.5 rounded-md border transition cursor-pointer flex items-center gap-1 ${
                selectedRating === star
                  ? 'bg-[#003E83] text-white border-[#003E83] shadow-xs'
                  : 'bg-gray-50 dark:bg-zinc-800 border-gray-200 dark:border-zinc-700 text-gray-700 dark:text-zinc-300 hover:bg-gray-100 dark:hover:bg-zinc-700/60'
              }`}
            >
              {star === 'all' ? (
                'All Ratings'
              ) : (
                <span className="flex items-center gap-1">
                  <span>{star} Star</span>
                  <Star size={11} className="fill-amber-400 text-amber-400 shrink-0" />
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Filter Toolbar Card (matching Bookings & Staff standard) */}
      <div className="bg-white dark:bg-zinc-900 p-3 sm:p-4 rounded-md border border-gray-200 dark:border-zinc-800 shadow-xs mb-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-zinc-500 pointer-events-none" />
            <input
              type="text"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder="Search reviews by guest name, title, or comment..."
              className="w-full pl-9 pr-8 py-1.5 rounded-md border border-gray-200 dark:border-zinc-700 bg-gray-50 dark:bg-zinc-800 text-xs sm:text-sm text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-zinc-500 focus:outline-none focus:ring-1 focus:ring-[#003E83] dark:focus:ring-blue-500 transition"
            />
            {localSearch && (
              <button
                type="button"
                onClick={() => setLocalSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-zinc-200 cursor-pointer"
                aria-label="Clear search"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <div className="relative">
              <select
                value={selectedRating}
                onChange={(e) => setSelectedRating(e.target.value)}
                className="appearance-none pl-3 pr-8 py-1.5 rounded-md border border-gray-200 dark:border-zinc-700 bg-gray-50 dark:bg-zinc-800 text-xs sm:text-sm text-gray-700 dark:text-zinc-200 focus:outline-none focus:ring-1 focus:ring-[#003E83] dark:focus:ring-blue-500 cursor-pointer transition"
              >
                <option value="all">All Ratings</option>
                <option value="5">5 Stars</option>
                <option value="4">4 Stars</option>
                <option value="3">3 Stars</option>
                <option value="2">2 Stars</option>
                <option value="1">1 Star</option>
              </select>
              <ChevronDown size={14} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 dark:text-zinc-500" />
            </div>

            {(localSearch || selectedRating !== 'all') && (
              <button
                type="button"
                onClick={resetReviewFilters}
                className="p-1.5 rounded-md text-gray-400 dark:text-zinc-500 hover:text-gray-600 dark:hover:text-zinc-200 hover:bg-gray-100 dark:hover:bg-zinc-800 transition cursor-pointer"
                title="Clear all filters"
                aria-label="Clear all filters"
              >
                <X size={15} />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Reviews List */}
      {isLoading ? (
        <div className="py-16">
          <LoadingSpinner text="Loading customer reviews..." />
        </div>
      ) : filteredReviews.length === 0 ? (
        <EmptyState
          icon={Star}
          title="No reviews found"
          description="There are currently no reviews matching this filter rating or search term."
          action={
            localSearch || selectedRating !== 'all' ? (
              <button
                type="button"
                onClick={resetReviewFilters}
                className="px-3.5 py-2 rounded-md bg-[#003E83] hover:bg-[#002e62] text-white text-xs font-medium shadow-xs transition-colors cursor-pointer"
              >
                Clear All Filters
              </button>
            ) : null
          }
        />
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-gray-900 dark:text-white tracking-tight">
              Customer Reviews
            </h2>
            <span className="text-xs text-gray-500 dark:text-zinc-400 font-medium">
              {filteredReviews.length} review{filteredReviews.length !== 1 ? 's' : ''}
            </span>
          </div>

          <div className="space-y-3">
            {filteredReviews.map((r) => (
              <div
                key={r.id}
                className="p-4 sm:p-5 rounded-md bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 shadow-xs space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-full bg-gray-100 dark:bg-zinc-800 text-gray-700 dark:text-zinc-300 flex items-center justify-center font-bold text-xs uppercase shrink-0">
                      {r.user?.name ? r.user.name.charAt(0).toUpperCase() : 'G'}
                    </div>
                    <div>
                      <div className="font-semibold text-xs sm:text-sm text-gray-900 dark:text-white">
                        {r.user?.name || 'Tourist Guest'}
                      </div>
                      <div className="text-[11px] text-gray-400 dark:text-zinc-500">
                        {r.created_at ? new Date(r.created_at).toLocaleDateString() : 'Recent'}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 text-amber-500 font-bold text-xs bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 rounded-md border border-amber-200 dark:border-amber-800/60">
                    <Star size={12} className="fill-amber-400" />
                    <span>{r.rating || 5}.0</span>
                  </div>
                </div>

                {r.title && (
                  <h4 className="font-semibold text-xs text-gray-900 dark:text-white">
                    {r.title}
                  </h4>
                )}

                <p className="text-xs text-gray-600 dark:text-zinc-300 leading-relaxed">
                  {r.comment}
                </p>

                {/* Owner Reply if exists */}
                {(r.owner_reply || r.reply) && (
                  <div className="p-3 rounded-md bg-blue-50/70 dark:bg-blue-950/40 border border-blue-200/80 dark:border-blue-900/60 text-xs space-y-1">
                    <div className="font-semibold text-[#003E83] dark:text-blue-300 flex items-center gap-1.5 text-xs">
                      <CheckCircle2 size={13} />
                      <span>Official Response from {selectedBusiness.name}:</span>
                    </div>
                    <p className="text-gray-700 dark:text-zinc-300 pl-4 text-xs">
                      {r.owner_reply || r.reply}
                    </p>
                  </div>
                )}

                <div className="pt-3 border-t border-gray-100 dark:border-zinc-800 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-gray-400 dark:text-zinc-500">
                    {r.owner_reply || r.reply ? 'Official response published' : 'Awaiting business reply'}
                  </span>
                  <TableActionGroup
                    actions={[
                      {
                        key: 'reply',
                        label: r.owner_reply || r.reply ? 'Update Reply' : 'Reply to Review',
                        icon: Reply,
                        tone: 'blue',
                        onClick: () => handleOpenReply(r),
                      },
                    ]}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Reply Modal */}
      {replyingReview && (
        <ModalPortal onClose={() => setReplyingReview(null)}>
          <div
            onClick={() => setReplyingReview(null)}
            className="fixed inset-0 z-[9990] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-alert-backdrop"
          >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-md bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 p-6 shadow-2xl animate-alert-popup space-y-4 max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between gap-2 border-b border-gray-200 dark:border-zinc-800 pb-3">
              <h3 className="text-base font-bold text-gray-900 dark:text-white truncate">
                Official Reply to {replyingReview.user?.name || 'Customer'}
              </h3>
              <button
                type="button"
                onClick={() => setReplyingReview(null)}
                className="p-1.5 rounded-md text-gray-400 dark:text-zinc-500 hover:text-gray-600 dark:hover:text-zinc-200 hover:bg-gray-100 dark:hover:bg-zinc-800 transition cursor-pointer shrink-0"
                aria-label="Close reply modal"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-3 rounded-md bg-gray-50 dark:bg-zinc-800 text-xs text-gray-600 dark:text-zinc-300 italic border border-gray-100 dark:border-zinc-700">
              "{replyingReview.comment}"
            </div>

            <form onSubmit={handleSendReply} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-gray-700 dark:text-zinc-300 mb-1">
                  Your Response
                </label>
                <textarea
                  required
                  rows={4}
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Thank the guest for their visit and address any feedback..."
                  className="w-full px-3 py-2 rounded-md border border-gray-200 dark:border-zinc-700 bg-gray-50 dark:bg-zinc-800 text-xs sm:text-sm text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-zinc-500 focus:outline-none focus:ring-1 focus:ring-[#003E83] dark:focus:ring-blue-500 transition resize-none leading-relaxed"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-200 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => setReplyingReview(null)}
                  className="px-3.5 py-1.5 rounded-md border border-gray-200 dark:border-zinc-700 text-xs font-medium text-gray-700 dark:text-zinc-300 hover:bg-gray-100 dark:hover:bg-zinc-800 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingReply}
                  className="px-4 py-1.5 rounded-md bg-[#003E83] hover:bg-[#002e62] disabled:opacity-50 text-white text-xs font-medium transition shadow-xs cursor-pointer"
                >
                  {isSubmittingReply ? 'Publishing...' : 'Publish Reply'}
                </button>
              </div>
            </form>
          </div>
        </div>
        </ModalPortal>
      )}
    </div>
  );
}
