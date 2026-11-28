import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Calendar,
  Clock,
  Users,
  Star,
  CreditCard,
  QrCode,
  AlertTriangle,
  ShieldCheck,
  Printer,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  Eye,
  RotateCcw,
  XCircle
} from 'lucide-react';
import travelService from '../../services/travelService';
import { useAlert } from '../../context/AlertContext';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import EmptyState from '../../components/common/EmptyState';
import Badge from '../../components/common/Badge';
import Pagination from '../../components/common/Pagination';
import useRealtimeSync from '../../hooks/useRealtimeSync';
import realtimeHub from '../../utils/realtimeHub';
import CheckoutModal from '../../components/booking/CheckoutModal';
import BookingVoucherModal from '../../components/booking/BookingVoucherModal';
import RefundRequestModal from '../../components/booking/RefundRequestModal';
import ModalPortal from '../../components/common/ModalPortal';

const ITEMS_PER_PAGE = 9;

export default function Bookings() {
  const { showSuccess, showError, showConfirm } = useAlert();

  const [bookings, setBookings] = useState([]);
  const [bookingStats, setBookingStats] = useState({});
  const [pagination, setPagination] = useState({ current_page: 1, last_page: 1, total: 0, per_page: 9 });
  const [selectedFilter, setSelectedFilter] = useState('all');
  const [currentPage, setCurrentPage] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [activeBookingDetails, setActiveBookingDetails] = useState(null);

  // New Booking Management Modals
  const [selectedBookingForCheckout, setSelectedBookingForCheckout] = useState(null);
  const [selectedBookingForVoucher, setSelectedBookingForVoucher] = useState(null);
  const [selectedBookingForRefund, setSelectedBookingForRefund] = useState(null);

  // Review Modal
  const [selectedBookingForReview, setSelectedBookingForReview] = useState(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);

  const fetchBookings = useCallback((isSilent = false) => {
    if (!isSilent) setIsLoading(true);
    travelService.getBookings({
      page: currentPage,
      per_page: ITEMS_PER_PAGE,
      status: selectedFilter !== 'all' ? selectedFilter : undefined,
    })
      .then((res) => {
        if (res?.success) {
          const list = res.data?.bookings || res.data?.data || res.data || [];
          setBookings(Array.isArray(list) ? list : []);
          setBookingStats(res.data?.statistics || {});
          if (res.data?.pagination) setPagination(res.data.pagination);
        } else {
          setBookings([]);
        }
      })
      .catch((err) => {
        console.error('Failed to fetch bookings from API:', err);
        setBookings([]);
      })
      .finally(() => {
        if (!isSilent) setIsLoading(false);
      });
  }, [currentPage, selectedFilter]);

  useEffect(() => {
    fetchBookings();
  }, [fetchBookings]);

  // Real-Time Background Synchronization
  useRealtimeSync(
    () => fetchBookings(true),
    15000,
    ['booking_updated', 'payment_updated', 'refund_updated', 'notification_received']
  );

  const handleCancelBooking = async (bookingId) => {
    const confirmed = await showConfirm({
      title: 'Cancel Reservation',
      message: 'Are you sure you want to cancel this booking reservation in the database?',
      confirmText: 'Yes, Cancel Booking',
      type: 'danger',
    });

    if (!confirmed) return;

    try {
      const res = await travelService.cancelBooking(bookingId, 'Cancelled by tourist user');
      if (res?.success) {
        showSuccess('Your booking has been cancelled in the database.');
        fetchBookings(true);
        realtimeHub.emit('booking_updated', { bookingId, status: 'cancelled' });
        if (activeBookingDetails?.id === bookingId) {
          setActiveBookingDetails(null);
        }
      } else {
        showError(res?.message || 'Failed to cancel booking.');
      }
    } catch (err) {
      showError(err?.message || 'Unable to cancel booking.');
    }
  };

  const handleReviewSubmit = async (e) => {
    e.preventDefault();
    if (!reviewComment.trim()) {
      showError('Please write your review feedback.');
      return;
    }

    setIsSubmittingReview(true);
    try {
      if (selectedBookingForReview?.business_id) {
        await travelService.postBusinessReview(selectedBookingForReview.business_id, {
          rating: reviewRating,
          comment: reviewComment.trim(),
        });
      } else if (selectedBookingForReview?.place_id) {
        await travelService.createReview({
          place_id: selectedBookingForReview.place_id,
          rating: reviewRating,
          comment: reviewComment.trim(),
        });
      }
      showSuccess('Your review has been submitted to the database.', 'Review Saved');
      realtimeHub.emit('review_updated');
      setSelectedBookingForReview(null);
      setReviewComment('');
      setReviewRating(5);
    } catch (err) {
      showError(err?.message || 'Unable to post review to API.');
    } finally {
      setIsSubmittingReview(false);
    }
  };

  const filteredBookings = bookings;

  const getStatusBadgeVariant = (status) => {
    switch ((status || '').toLowerCase()) {
      case 'confirmed':
        return 'success';
      case 'pending':
        return 'warning';
      case 'cancelled':
        return 'danger';
      case 'completed':
        return 'info';
      default:
        return 'neutral';
    }
  };

  const totalPages = pagination.last_page;
  const paginatedBookings = filteredBookings;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10">
      {/* Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="text-xs font-semibold text-[#002D62] dark:text-blue-400 uppercase tracking-wider mb-1">
            Travel Schedule
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
            My Bookings & Reservations
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-zinc-400 mt-1">
            View reservations and bookings stored in the database.
          </p>
        </div>

        <Link
          to="/tours"
          className="px-4 py-2.5 rounded-md bg-[#002D62] hover:bg-[#001f44] text-white text-xs font-bold shadow-sm transition self-start sm:self-auto"
        >
          Book New Experience
        </Link>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-1.5 p-1 rounded-md bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-xs font-semibold overflow-x-auto">
        {[
          { key: 'all', label: `All (${bookingStats.total ?? pagination.total})` },
          { key: 'pending', label: `Pending (${bookingStats.pending ?? 0})` },
          { key: 'confirmed', label: `Confirmed (${bookingStats.confirmed ?? 0})` },
          { key: 'completed', label: `Completed (${bookingStats.completed ?? 0})` },
          { key: 'refunded', label: `Refunded (${bookingStats.refunded ?? 0})` },
          { key: 'cancelled', label: `Cancelled (${bookingStats.cancelled ?? 0})` },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => {
              setCurrentPage(1);
              setSelectedFilter(tab.key);
            }}
            className={`px-4 py-2 rounded-md transition cursor-pointer whitespace-nowrap ${selectedFilter === tab.key
              ? 'bg-[#002D62] text-white shadow-xs'
              : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-zinc-800'
              }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Bookings List */}
      {isLoading ? (
        <LoadingSpinner text="Querying database for your bookings..." />
      ) : filteredBookings.length === 0 ? (
        <EmptyState
          icon={Calendar}
          title="No bookings found in database"
          description="You do not have any reservations in this status category."
          action={
            <Link
              to="/tours"
              className="px-4 py-2 rounded-md bg-[#002D62] text-white text-xs font-bold shadow-sm"
            >
              Browse Tour Packages
            </Link>
          }
        />
      ) : (
        <div className="space-y-8">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {paginatedBookings.map((b) => (
              <div
                key={b.id}
                className="p-6 rounded-md bg-white dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800 shadow-xs hover:shadow-md transition-all flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-[11px] font-mono font-bold text-slate-400">
                      #{b.booking_reference || `BK-${b.id}`}
                    </span>
                    <div className="flex items-center gap-1.5 flex-wrap justify-end">
                      <Badge variant={getStatusBadgeVariant(b.status)}>
                        {b.status || 'pending'}
                      </Badge>
                      {b.payment_status === 'paid' ? (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400">
                          Paid
                        </span>
                      ) : b.payment_status === 'refunded' ? (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-400">
                          Refunded
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400">
                          {b.payment_status || 'Unpaid'}
                        </span>
                      )}
                      {b.operational_status && b.operational_status !== 'pending' && (
                        <span className="px-1.5 py-0.5 rounded text-[9px] font-semibold uppercase bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300">
                          {b.operational_status.replace('_', ' ')}
                        </span>
                      )}
                    </div>
                  </div>

                  <div>
                    <h3 className="font-extrabold text-base text-slate-900 dark:text-white line-clamp-1" title={b.service_name || b.service?.name || b.items?.[0]?.item_name || b.tour_title || b.tour?.title || b.place_name || b.place?.name || b.business_name || b.business?.name || 'Tour Reservation'}>
                      {b.service_name || b.service?.name || b.items?.[0]?.item_name || b.tour_title || b.tour?.title || b.place_name || b.place?.name || b.business_name || b.business?.name || 'Tour Reservation'}
                    </h3>
                    {(b.business_name || b.business?.name) && (
                      <p className="text-[11px] font-medium text-slate-400 dark:text-zinc-500 truncate mt-0.5">
                        {b.business_name || b.business?.name}
                      </p>
                    )}
                  </div>

                  <div className="mt-3.5 space-y-2 text-xs text-slate-600 dark:text-zinc-400">
                    <div className="flex items-center gap-2">
                      <Calendar size={14} className="text-[#002D62] dark:text-blue-400 shrink-0" />
                      <span><strong>Date:</strong> {b.check_in_date || b.booking_date}</span>
                    </div>
                    {(b.check_out_date || b.booking_time) && (
                      <div className="flex items-center gap-2">
                        <Clock size={14} className="text-[#002D62] dark:text-blue-400 shrink-0" />
                        <span><strong>{b.check_out_date ? 'Check-out:' : 'Time:'}</strong> {b.check_out_date || b.booking_time}</span>
                      </div>
                    )}
                    <div className="flex items-center gap-2">
                      <Users size={14} className="text-[#002D62] dark:text-blue-400 shrink-0" />
                      <span><strong>Guests:</strong> {b.guests_count || b.number_of_guests || 1} participant(s)</span>
                    </div>
                  </div>

                  {b.special_requests && (
                    <div className="mt-3.5 p-3 rounded-md bg-slate-50 dark:bg-zinc-800/60 text-[11px] text-slate-600 dark:text-zinc-400">
                      <span className="font-bold text-slate-700 dark:text-zinc-300 block mb-0.5">Special Requests:</span>
                      <p className="line-clamp-2">{b.special_requests}</p>
                    </div>
                  )}
                </div>

                <div className="mt-5 pt-4 border-t border-slate-100 dark:border-zinc-800 space-y-3">
                  {/* Total Price and Reference / Pay KHQR */}
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-[10px] text-slate-400 dark:text-zinc-500 uppercase font-bold tracking-wider block">
                        Total Price
                      </span>
                      <span className="font-black text-slate-900 dark:text-white text-base">
                        {b.total_amount || b.total_price ? `$${Number(b.total_amount || b.total_price).toFixed(2)}` : 'Inquiry / Free'}
                      </span>
                    </div>

                    {/* Pay KHQR Button (if unpaid) */}
                    {b.payment_status !== 'paid' && b.status !== 'cancelled' && b.status !== 'refunded' && Number(b.total_amount || b.total_price || 0) > 0 ? (
                      <button
                        type="button"
                        onClick={() => setSelectedBookingForCheckout(b)}
                        className="px-3.5 py-1.5 rounded-md border border-emerald-600 bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center gap-1.5 transition cursor-pointer text-xs shadow-2xs"
                      >
                        <CreditCard size={13} />
                        <span>Pay KHQR</span>
                      </button>
                    ) : (
                      <div className="text-right">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-zinc-500 block">
                          Voucher ID
                        </span>
                        <span className="font-mono text-xs font-bold text-slate-700 dark:text-zinc-300">
                          #{b.booking_reference || b.booking_code || `BK-${b.id}`}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Actions Grid - Symmetrical full width */}
                  <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-zinc-800/80">
                    {/* Pass / QR */}
                    <button
                      type="button"
                      onClick={() => setSelectedBookingForVoucher(b)}
                      className="flex-1 min-w-0 py-2 px-2 rounded-md border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:border-[#002D62] dark:hover:border-blue-400 hover:bg-blue-50/60 dark:hover:bg-blue-950/20 text-[#002D62] dark:text-blue-400 font-bold flex items-center justify-center gap-1.5 transition cursor-pointer text-xs shadow-2xs"
                      title="View Digital Pass & QR Code"
                    >
                      <QrCode size={13} className="shrink-0" />
                      <span className="truncate">Pass / QR</span>
                    </button>

                    {/* Refund */}
                    {b.payment_status === 'paid' && b.status !== 'cancelled' && b.status !== 'refunded' && b.status !== 'refund_pending' && b.status !== 'completed' && (
                      <button
                        type="button"
                        onClick={() => setSelectedBookingForRefund(b)}
                        className="flex-1 min-w-0 py-2 px-2 rounded-md border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:border-amber-400 hover:bg-amber-50/60 dark:hover:bg-amber-950/20 text-amber-700 dark:text-amber-400 font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer text-xs shadow-2xs"
                        title="Request Cancellation Refund"
                      >
                        <RotateCcw size={13} className="shrink-0 text-amber-600 dark:text-amber-400" />
                        <span className="truncate">Refund</span>
                      </button>
                    )}

                    {/* Review */}
                    {b.status === 'completed' && (
                      <button
                        type="button"
                        onClick={() => setSelectedBookingForReview(b)}
                        className="flex-1 min-w-0 py-2 px-2 rounded-md border border-amber-300 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-950/30 hover:bg-amber-100/70 text-amber-700 dark:text-amber-400 font-bold flex items-center justify-center gap-1.5 transition cursor-pointer text-xs shadow-2xs"
                      >
                        <Star size={13} className="shrink-0 fill-amber-400 text-amber-400" />
                        <span className="truncate">Review</span>
                      </button>
                    )}

                    {/* Cancel */}
                    {(b.status === 'pending' || b.status === 'awaiting_payment') && (
                      <button
                        type="button"
                        onClick={() => handleCancelBooking(b.id)}
                        className="flex-1 min-w-0 py-2 px-2 rounded-md border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:border-rose-400 hover:bg-rose-50/60 dark:hover:bg-rose-950/20 text-rose-600 dark:text-rose-400 font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer text-xs shadow-2xs"
                      >
                        <XCircle size={13} className="shrink-0 text-rose-500" />
                        <span className="truncate">Cancel</span>
                      </button>
                    )}

                    {/* Details */}
                    <button
                      type="button"
                      onClick={() => setActiveBookingDetails(b)}
                      className="flex-1 min-w-0 py-2 px-2 rounded-md border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:bg-slate-50 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-200 font-semibold flex items-center justify-center gap-1.5 transition text-xs cursor-pointer shadow-2xs"
                    >
                      <Eye size={13} className="shrink-0 text-slate-500 dark:text-zinc-400" />
                      <span className="truncate">Details</span>
                    </button>
                  </div>
                </div>
              </div>
            ))}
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

      {/* Write Experience Review Modal */}
      {selectedBookingForReview && (
        <ModalPortal onClose={() => setSelectedBookingForReview(null)}>
          <div className="fixed inset-0 z-[9990] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-alert-backdrop">
            <div className="w-full max-w-lg rounded-md bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 p-6 sm:p-8 shadow-2xl animate-alert-popup space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-zinc-800 pb-3">
                <div>
                  <span className="text-[10px] font-bold text-amber-500 uppercase tracking-wider">
                    Post Experience Review
                  </span>
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white line-clamp-1">
                    {selectedBookingForReview.service?.name || selectedBookingForReview.business?.name || 'Completed Booking'}
                  </h3>
                </div>
              </div>

              <form onSubmit={handleReviewSubmit} className="space-y-4 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-zinc-300 mb-1.5">Rating</label>
                  <div className="flex items-center gap-1.5">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setReviewRating(s)}
                        className="p-1 hover:scale-110 transition cursor-pointer"
                      >
                        <Star size={24} className={s <= reviewRating ? 'fill-amber-400 text-amber-400' : 'text-slate-300 dark:text-zinc-700'} />
                      </button>
                    ))}
                    <span className="ml-2 font-bold text-amber-500">{reviewRating} / 5 Stars</span>
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-zinc-300 mb-1">
                    How was your completed travel experience? *
                  </label>
                  <textarea
                    rows={4}
                    required
                    value={reviewComment}
                    onChange={(e) => setReviewComment(e.target.value)}
                    placeholder="Share details to store in database..."
                    className="w-full px-3.5 py-2.5 rounded-md bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-slate-900 dark:text-white"
                  />
                </div>

                <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100 dark:border-zinc-800">
                  <button
                    type="button"
                    onClick={() => setSelectedBookingForReview(null)}
                    className="px-4 py-2 rounded-md border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:bg-slate-50 dark:hover:bg-zinc-700 text-xs font-semibold text-slate-700 dark:text-zinc-200 transition cursor-pointer shadow-2xs"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingReview}
                    className="px-5 py-2 rounded-md bg-[#002D62] hover:bg-[#001f44] text-white font-bold text-xs transition shadow-xs disabled:opacity-50 cursor-pointer"
                  >
                    {isSubmittingReview ? 'Submitting to DB...' : 'Post Review'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Booking Details Modal */}
      {activeBookingDetails && (
        <ModalPortal onClose={() => setActiveBookingDetails(null)}>
          <div className="fixed inset-0 z-[9990] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-alert-backdrop">
            <div className="w-full max-w-lg rounded-md bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 p-6 sm:p-8 shadow-2xl animate-alert-popup space-y-5">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-zinc-800 pb-3">
                <div>
                  <span className="text-[11px] font-mono font-bold text-slate-400">
                    Reference: #{activeBookingDetails.booking_reference || activeBookingDetails.id}
                  </span>
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                    Reservation Summary
                  </h3>
                </div>
                <Badge variant={getStatusBadgeVariant(activeBookingDetails.status)}>
                  {activeBookingDetails.status}
                </Badge>
              </div>

              <div className="space-y-3 text-xs text-slate-600 dark:text-zinc-300">
                <div>
                  <strong>Destination / Service:</strong>{' '}
                  <span className="text-slate-900 dark:text-white font-semibold">
                    {activeBookingDetails.service?.name || activeBookingDetails.place?.name || activeBookingDetails.business?.name || 'Tour'}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div><strong>Visit Date:</strong> {activeBookingDetails.booking_date}</div>
                  <div><strong>Time:</strong> {activeBookingDetails.booking_time || 'Flexible'}</div>
                </div>
                <div><strong>Party Size:</strong> {activeBookingDetails.guests_count || activeBookingDetails.number_of_guests || 1} Person(s)</div>
                <div><strong>Payment Status:</strong> {activeBookingDetails.payment_status || 'Unpaid / At Venue'}</div>
                {activeBookingDetails.special_requests && (
                  <div className="p-3 rounded-md bg-slate-50 dark:bg-zinc-800">
                    <strong>Notes:</strong> {activeBookingDetails.special_requests}
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-zinc-800 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const b = activeBookingDetails;
                    setActiveBookingDetails(null);
                    setSelectedBookingForVoucher(b);
                  }}
                  className="px-4 py-2 rounded-md bg-[#002D62] hover:bg-[#001f44] text-white font-bold text-xs flex items-center gap-1.5 transition cursor-pointer shadow-xs"
                >
                  <Printer size={13} />
                  <span>Print Voucher</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveBookingDetails(null)}
                  className="px-5 py-2 rounded-md border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:bg-slate-50 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-200 font-semibold text-xs transition cursor-pointer shadow-2xs"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Checkout Modal */}
      {selectedBookingForCheckout && (
        <CheckoutModal
          booking={selectedBookingForCheckout}
          onClose={() => setSelectedBookingForCheckout(null)}
          onPaymentSuccess={(paymentRes) => {
            fetchBookings(true);
            const settled = {
              ...selectedBookingForCheckout,
              ...(paymentRes?.booking || {}),
              payment_status: 'paid',
              status: 'confirmed',
            };
            setSelectedBookingForCheckout(null);
            setSelectedBookingForVoucher(settled);
          }}
        />
      )}

      {/* Booking Voucher & QR Modal */}
      {selectedBookingForVoucher && (
        <BookingVoucherModal
          booking={selectedBookingForVoucher}
          onClose={() => setSelectedBookingForVoucher(null)}
        />
      )}

      {/* Refund Request Modal */}
      {selectedBookingForRefund && (
        <RefundRequestModal
          booking={selectedBookingForRefund}
          onClose={() => setSelectedBookingForRefund(null)}
          onSuccess={() => {
            fetchBookings(true);
            setSelectedBookingForRefund(null);
          }}
        />
      )}
    </div>
  );
}
