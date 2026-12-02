import { useState, useEffect, useCallback, useMemo } from 'react';
import { useOutletContext } from 'react-router-dom';
import {
  CalendarCheck,
  Search,
  Clock,
  CheckCircle2,
  XCircle,
  RefreshCw,
  X,
  DollarSign,
  Users,
  Calendar,
  QrCode,
  UserPlus,
  AlertTriangle,
  Printer,
  ChevronDown,
  Eye,
  Mail,
  ClipboardCheck
} from 'lucide-react';
import businessOwnerService from '../../services/businessOwnerService';
import { useAlert } from '../../context/AlertContext';
import { useSearch } from '../../context/SearchContext';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import EmptyState from '../../components/common/EmptyState';
import Badge from '../../components/common/Badge';
import Pagination from '../../components/common/Pagination';
import useRealtimeSync from '../../hooks/useRealtimeSync';
import realtimeHub from '../../utils/realtimeHub';
import QrScannerModal from '../../components/business/QrScannerModal';
import BookingVoucherModal from '../../components/booking/BookingVoucherModal';
import ModalPortal from '../../components/common/ModalPortal';
import TableActionGroup from '../../components/common/TableActionGroup';

const OPERATIONAL_STATUS_OPTIONS = [
  { value: 'pending', label: 'Pending' },
  { value: 'ready', label: 'Ready' },
  { value: 'checked_in', label: 'Checked In' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'no_show', label: 'No Show' },
];

export default function BusinessBookings() {
  const { selectedBusiness } = useOutletContext();
  const { showSuccess, showError, showConfirm } = useAlert();
  const { searchTerm: globalSearch } = useSearch();

  const [bookings, setBookings] = useState([]);
  const [pagination, setPagination] = useState({ current_page: 1, last_page: 1, total: 0, per_page: 15 });
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // QR Scanner Modal
  const [isQrScannerOpen, setIsQrScannerOpen] = useState(false);
  const [selectedBookingForVoucher, setSelectedBookingForVoucher] = useState(null);

  // Staff Assignment State
  const [assigningBooking, setAssigningBooking] = useState(null);
  const [staffList, setStaffList] = useState([]);
  const [selectedStaffId, setSelectedStaffId] = useState('');
  const [assignmentRole, setAssignmentRole] = useState('tour_guide');
  const [assignmentNotes, setAssignmentNotes] = useState('');
  const [isSubmittingAssignment, setIsSubmittingAssignment] = useState(false);

  // Check-in / Operational Status Modal State
  const [checkInBooking, setCheckInBooking] = useState(null);
  const [selectedOperationalStatus, setSelectedOperationalStatus] = useState('ready');
  const [isUpdatingCheckIn, setIsUpdatingCheckIn] = useState(false);

  // Refund Review State
  const [reviewingRefundBooking, setReviewingRefundBooking] = useState(null);
  const [refundRejectionReason, setRefundRejectionReason] = useState('');
  const [isSubmittingRefund, setIsSubmittingRefund] = useState(false);

  // Filters
  const [localSearch, setLocalSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [paymentStatusFilter, setPaymentStatusFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);

  // Detail Modal
  const [activeBooking, setActiveBooking] = useState(null);

  const activeSearch = globalSearch || localSearch;

  const fetchBookings = useCallback((targetPage, isManual = false, isSilent = false) => {
    if (isManual) setIsRefreshing(true);
    else if (!isSilent) setIsLoading(true);

    const params = {
      page: targetPage,
      per_page: 15,
    };
    if (activeSearch.trim()) params.search = activeSearch.trim();
    if (statusFilter) params.status = statusFilter;
    if (paymentStatusFilter) params.payment_status = paymentStatusFilter;
    if (dateFrom) params.date_from = dateFrom;
    if (dateTo) params.date_to = dateTo;
    if (selectedBusiness?.id) params.business_id = selectedBusiness.id;

    businessOwnerService
      .getBookings(params)
      .then((res) => {
        if (res?.success) {
          const list = res.data?.bookings || res.data || [];
          setBookings(Array.isArray(list) ? list : []);
          if (res.data?.pagination) {
            setPagination(res.data.pagination);
          } else if (res.meta) {
            setPagination({
              current_page: res.meta.current_page || 1,
              last_page: res.meta.last_page || 1,
              total: res.meta.total || 0,
              per_page: res.meta.per_page || 15,
            });
          }
        }
      })
      .catch((err) => {
        console.warn('Failed to fetch business bookings:', err);
      })
      .finally(() => {
        if (!isSilent) setIsLoading(false);
        setIsRefreshing(false);
      });
  }, [activeSearch, statusFilter, paymentStatusFilter, dateFrom, dateTo, selectedBusiness?.id]);

  useEffect(() => {
    fetchBookings(page);
  }, [fetchBookings, page]);

  // Real-Time Background Synchronization
  useRealtimeSync(
    () => fetchBookings(page, false, true),
    15000,
    ['booking_updated', 'payment_updated', 'refund_updated', 'notification_received']
  );

  const handleConfirm = async (id) => {
    try {
      const res = await businessOwnerService.confirmBooking(id);
      if (res?.success) {
        showSuccess('Booking confirmed! Traveler has been notified.');
        fetchBookings(page, false, true);
        realtimeHub.emit('booking_updated', { bookingId: id, status: 'confirmed' });
        if (activeBooking?.id === id) setActiveBooking(null);
      }
    } catch (err) {
      showError(err.message || 'Failed to confirm booking.');
    }
  };

  const handleComplete = async (id) => {
    try {
      const res = await businessOwnerService.completeBooking(id);
      if (res?.success) {
        showSuccess('Booking marked as completed! Payment recorded.');
        fetchBookings(page, false, true);
        realtimeHub.emit('booking_updated', { bookingId: id, status: 'completed' });
        if (activeBooking?.id === id) setActiveBooking(null);
      }
    } catch (err) {
      showError(err.message || 'Failed to complete booking.');
    }
  };

  const handleReject = async (id) => {
    const confirmed = await showConfirm({
      title: 'Reject Reservation',
      message: 'Decline this customer booking request?',
      confirmText: 'Reject Booking',
      type: 'danger',
    });
    if (!confirmed) return;

    try {
      const res = await businessOwnerService.rejectBooking(id, 'Capacity reached');
      if (res?.success) {
        showSuccess('Booking reservation declined.');
        fetchBookings(page, false, true);
        realtimeHub.emit('booking_updated', { bookingId: id, status: 'rejected' });
        if (activeBooking?.id === id) setActiveBooking(null);
      }
    } catch (err) {
      showError(err.message || 'Failed to decline booking.');
    }
  };

  const handleOpenAssignment = async (booking) => {
    setAssigningBooking(booking);
    setAssignmentNotes('');
    setAssignmentRole(booking.booking_type === 'transport' ? 'driver' : 'tour_guide');
    try {
      const staffParams = booking?.business_id
        ? { business_id: booking.business_id }
        : selectedBusiness?.id
          ? { business_id: selectedBusiness.id }
          : {};
      const res = await businessOwnerService.getStaff(staffParams);
      if (res?.success) {
        const staff = res.data?.members || res.data || [];
        setStaffList(staff);
        if (staff.length > 0) setSelectedStaffId(String(staff[0].user_id || staff[0].id));
      }
    } catch {
      setStaffList([]);
    }
  };

  const handleSubmitAssignment = async (e) => {
    e.preventDefault();
    if (!selectedStaffId) {
      showError('Please select a staff member to assign.');
      return;
    }
    setIsSubmittingAssignment(true);
    try {
      const res = await businessOwnerService.assignStaff(assigningBooking.id, {
        staff_user_id: Number(selectedStaffId),
        assignment_role: assignmentRole,
        notes: assignmentNotes.trim() || undefined,
      });
      if (res?.success) {
        showSuccess('Staff member assigned to booking successfully.');
        setAssigningBooking(null);
        fetchBookings(page, false, true);
      } else {
        showError(res?.message || 'Failed to assign staff.');
      }
    } catch (err) {
      showError(err?.message || 'Unable to assign staff.');
    } finally {
      setIsSubmittingAssignment(false);
    }
  };

  const handleOpenCheckIn = (booking) => {
    setCheckInBooking(booking);
    setSelectedOperationalStatus(booking.operational_status || 'ready');
  };

  const handleSubmitCheckIn = async (e) => {
    e.preventDefault();
    if (!checkInBooking) return;
    setIsUpdatingCheckIn(true);
    try {
      const res = await businessOwnerService.updateOperationalStatus(
        checkInBooking.id,
        selectedOperationalStatus
      );
      if (res?.success) {
        showSuccess(`Check-in status updated to "${selectedOperationalStatus.replace(/_/g, ' ')}".`);
        setCheckInBooking(null);
        fetchBookings(page, false, true);
      } else {
        showError(res?.message || 'Failed to update check-in status.');
      }
    } catch (err) {
      showError(err?.message || 'Unable to update check-in status.');
    } finally {
      setIsUpdatingCheckIn(false);
    }
  };

  const handleOpenRefundReview = (booking) => {
    setReviewingRefundBooking(booking);
    setRefundRejectionReason('');
  };

  const handleReviewRefundDecision = async (action) => {
    if (action === 'reject' && !refundRejectionReason.trim()) {
      showError('Please enter a rejection reason.');
      return;
    }

    setIsSubmittingRefund(true);
    try {
      const res = await businessOwnerService.reviewRefund(reviewingRefundBooking.id, {
        action,
        rejection_reason: action === 'reject' ? refundRejectionReason.trim() : undefined,
      });
      if (res?.success) {
        showSuccess(`Refund claim ${action === 'approve' ? 'approved' : 'rejected'}.`);
        setReviewingRefundBooking(null);
        fetchBookings(page, false, true);
      } else {
        showError(res?.message || 'Failed to process refund decision.');
      }
    } catch (err) {
      showError(err?.message || 'Unable to process refund.');
    } finally {
      setIsSubmittingRefund(false);
    }
  };

  const resetFilters = () => {
    setLocalSearch('');
    setStatusFilter('');
    setPaymentStatusFilter('');
    setDateFrom('');
    setDateTo('');
    setPage(1);
  };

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

  const getOperationalStatusStyle = (opStatus) => {
    switch (opStatus) {
      case 'ready':
        return 'border-emerald-300 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400';
      case 'checked_in':
        return 'border-teal-300 dark:border-teal-800/60 bg-teal-50/70 dark:bg-teal-950/30 text-teal-700 dark:text-teal-400';
      case 'in_progress':
        return 'border-blue-300 dark:border-blue-800/60 bg-blue-50/70 dark:bg-blue-950/30 text-blue-700 dark:text-blue-400';
      case 'completed':
        return 'border-indigo-300 dark:border-indigo-800/60 bg-indigo-50/70 dark:bg-indigo-950/30 text-indigo-700 dark:text-indigo-400';
      case 'no_show':
        return 'border-rose-300 dark:border-rose-800/60 bg-rose-50/70 dark:bg-rose-950/30 text-rose-700 dark:text-rose-400';
      default: // pending
        return 'border-amber-300 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/30 text-amber-700 dark:text-amber-400';
    }
  };

  // KPI stats summary
  const statsList = useMemo(() => {
    const total = pagination.total || bookings.length;
    const pending = bookings.filter((b) => (b.status || '').toLowerCase() === 'pending').length;
    const confirmed = bookings.filter((b) => (b.status || '').toLowerCase() === 'confirmed').length;
    const completed = bookings.filter((b) => (b.status || '').toLowerCase() === 'completed').length;

    return [
      {
        title: 'Total Bookings',
        value: total.toLocaleString(),
        subtext: 'All recorded reservations',
        icon: CalendarCheck,
        color: 'text-blue-600 dark:text-blue-400',
        bg: 'bg-blue-50 dark:bg-blue-950/40',
      },
      {
        title: 'Pending Review',
        value: pending.toLocaleString(),
        subtext: 'Awaiting confirmation',
        icon: Clock,
        color: 'text-amber-600 dark:text-amber-400',
        bg: 'bg-amber-50 dark:bg-amber-950/40',
      },
      {
        title: 'Confirmed',
        value: confirmed.toLocaleString(),
        subtext: 'Scheduled customer visits',
        icon: CheckCircle2,
        color: 'text-emerald-600 dark:text-emerald-400',
        bg: 'bg-emerald-50 dark:bg-emerald-950/40',
      },
      {
        title: 'Completed',
        value: completed.toLocaleString(),
        subtext: 'Fulfilled reservations',
        icon: DollarSign,
        color: 'text-purple-600 dark:text-purple-400',
        bg: 'bg-purple-50 dark:bg-purple-950/40',
      },
    ];
  }, [pagination.total, bookings]);

  const getBookingActions = (b) => {
    const hasAssigned = Boolean(b.assignments?.[0]);
    const actions = [
      {
        key: 'view',
        label: 'View Booking Details',
        icon: Eye,
        tone: 'purple',
        onClick: () => setActiveBooking(b),
      },
    ];

    if (b.status === 'refund_pending') {
      actions.push({
        key: 'refund',
        label: 'Review Refund Claim',
        icon: AlertTriangle,
        tone: 'blue',
        menuTone: 'warning',
        onClick: () => handleOpenRefundReview(b),
      });
    }

    if (b.status === 'pending') {
      actions.push({
        key: 'confirm',
        label: 'Confirm Booking',
        icon: CheckCircle2,
        tone: 'blue',
        menuTone: 'success',
        onClick: () => handleConfirm(b.id),
      });
    }

    if (b.status === 'confirmed') {
      actions.push({
        key: 'complete',
        label: 'Mark Completed',
        icon: CheckCircle2,
        tone: 'blue',
        menuTone: 'success',
        onClick: () => handleComplete(b.id),
      });
    }

    actions.push({
      key: 'voucher',
      label: 'Print Voucher',
      icon: Printer,
      tone: 'blue',
      onClick: () => setSelectedBookingForVoucher(b),
    });

    if (b.status === 'confirmed') {
      actions.push({
        key: 'check-in',
        label: 'Update Check-in',
        icon: ClipboardCheck,
        tone: 'blue',
        onClick: () => handleOpenCheckIn(b),
      });
    }

    actions.push({
      key: 'assign',
      label: hasAssigned ? 'Reassign Staff' : 'Assign Staff',
      icon: UserPlus,
      tone: 'blue',
      onClick: () => handleOpenAssignment(b),
    });

    if (b.status === 'pending') {
      actions.push({
        key: 'reject',
        label: 'Decline Booking',
        icon: XCircle,
        tone: 'danger',
        menuTone: 'danger',
        onClick: () => handleReject(b.id),
      });
    }

    return actions;
  };

  return (
    <div className="flex flex-col">
      {/* Page Header (matching tourism-admin) */}
      <div className="mb-6 md:mb-8">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white tracking-tight">
              Customer Bookings
            </h1>
            <p className="text-xs sm:text-sm text-gray-500 dark:text-zinc-400 mt-1">
              Review guest inquiries, confirm scheduled visits, and track reservation status.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => fetchBookings(page, true)}
              disabled={isRefreshing}
              className="flex items-center gap-1.5 px-3 py-2 rounded-md border border-gray-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:bg-gray-50 dark:hover:bg-zinc-700 text-gray-700 dark:text-zinc-200 text-xs sm:text-sm font-medium shadow-xs transition-colors cursor-pointer disabled:opacity-50"
              title="Refresh bookings"
            >
              <RefreshCw size={14} className={isRefreshing ? 'animate-spin text-[#003E83] dark:text-blue-400' : ''} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => setIsQrScannerOpen(true)}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#003E83] hover:bg-[#002e62] text-white text-xs sm:text-sm font-medium shadow-xs transition-colors cursor-pointer"
              title="Scan customer voucher pass QR code"
            >
              <QrCode size={15} />
              <span>Scan QR Pass</span>
            </button>
          </div>
        </div>
      </div>

      {/* KPI Stats Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6 sm:mb-8">
        {statsList.map((stat, idx) => {
          const Icon = stat.icon;
          return (
            <div
              key={idx}
              className="bg-white dark:bg-zinc-900 rounded-md p-4 shadow-xs border border-gray-200 dark:border-zinc-800 flex flex-col justify-between"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs text-gray-500 dark:text-zinc-400 font-medium truncate">
                    {stat.title}
                  </p>
                  <p className="text-lg md:text-xl font-bold text-gray-900 dark:text-white mt-1 tracking-tight">
                    {stat.value}
                  </p>
                </div>
                <div className={`p-2 rounded-md shrink-0 ${stat.bg}`}>
                  <Icon className={`w-4 h-4 md:w-5 md:h-5 ${stat.color}`} />
                </div>
              </div>
              <div className="flex items-center justify-between mt-2 pt-2 border-t border-gray-100 dark:border-zinc-800">
                <p className="text-[11px] text-gray-500 dark:text-zinc-400 truncate">
                  {stat.subtext}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Filter Toolbar (matching Staff & Business Hub standard) */}
      <div className="bg-white dark:bg-zinc-900 p-3 sm:p-4 rounded-md border border-gray-200 dark:border-zinc-800 shadow-xs mb-4">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          {/* Keyword Search */}
          <div className="relative flex-1 max-w-md">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-zinc-500 pointer-events-none" />
            <input
              type="text"
              value={localSearch}
              onChange={(e) => {
                setLocalSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search booking ref, guest name, or email..."
              className="w-full pl-9 pr-8 py-1.5 rounded-md border border-gray-200 dark:border-zinc-700 bg-gray-50 dark:bg-zinc-800 text-xs sm:text-sm text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-zinc-500 focus:outline-none focus:ring-1 focus:ring-[#003E83] dark:focus:ring-blue-500 transition"
            />
            {localSearch && (
              <button
                type="button"
                onClick={() => {
                  setLocalSearch('');
                  setPage(1);
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-zinc-200 cursor-pointer"
                aria-label="Clear search"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Status Filter */}
            <div className="relative">
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
                className="appearance-none pl-3 pr-8 py-1.5 rounded-md border border-gray-200 dark:border-zinc-700 bg-gray-50 dark:bg-zinc-800 text-xs sm:text-sm text-gray-700 dark:text-zinc-200 focus:outline-none focus:ring-1 focus:ring-[#003E83] dark:focus:ring-blue-500 cursor-pointer transition"
              >
                <option value="">All Statuses</option>
                <option value="pending">Pending Approval</option>
                <option value="confirmed">Confirmed</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </select>
              <ChevronDown size={14} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 dark:text-zinc-500" />
            </div>

            {/* Payment Status Filter */}
            <div className="relative">
              <select
                value={paymentStatusFilter}
                onChange={(e) => {
                  setPaymentStatusFilter(e.target.value);
                  setPage(1);
                }}
                className="appearance-none pl-3 pr-8 py-1.5 rounded-md border border-gray-200 dark:border-zinc-700 bg-gray-50 dark:bg-zinc-800 text-xs sm:text-sm text-gray-700 dark:text-zinc-200 focus:outline-none focus:ring-1 focus:ring-[#003E83] dark:focus:ring-blue-500 cursor-pointer transition"
              >
                <option value="">All Payments</option>
                <option value="paid">Paid</option>
                <option value="unpaid">Unpaid / Venue</option>
                <option value="refunded">Refunded</option>
              </select>
              <ChevronDown size={14} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 dark:text-zinc-500" />
            </div>

            {/* Date Range */}
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                aria-label="Filter from date"
                title="From date"
                value={dateFrom}
                onChange={(e) => {
                  setDateFrom(e.target.value);
                  setPage(1);
                }}
                className="px-2.5 py-1.5 rounded-md border border-gray-200 dark:border-zinc-700 bg-gray-50 dark:bg-zinc-800 text-xs sm:text-sm text-gray-700 dark:text-zinc-200 focus:outline-none focus:ring-1 focus:ring-[#003E83] dark:focus:ring-blue-500 transition"
              />
              <span className="text-xs text-gray-400 dark:text-zinc-500">to</span>
              <input
                type="date"
                aria-label="Filter to date"
                title="To date"
                value={dateTo}
                min={dateFrom}
                onChange={(e) => {
                  setDateTo(e.target.value);
                  setPage(1);
                }}
                className="px-2.5 py-1.5 rounded-md border border-gray-200 dark:border-zinc-700 bg-gray-50 dark:bg-zinc-800 text-xs sm:text-sm text-gray-700 dark:text-zinc-200 focus:outline-none focus:ring-1 focus:ring-[#003E83] dark:focus:ring-blue-500 transition"
              />
            </div>

            {(localSearch || statusFilter || paymentStatusFilter || dateFrom || dateTo) && (
              <button
                type="button"
                onClick={resetFilters}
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

      {/* Reservations Section */}
      {isLoading ? (
        <div className="py-16">
          <LoadingSpinner text="Retrieving booking requests..." />
        </div>
      ) : bookings.length === 0 ? (
        <EmptyState
          icon={CalendarCheck}
          title={
            localSearch || statusFilter || paymentStatusFilter || dateFrom || dateTo
              ? 'No bookings match current filters'
              : 'No customer bookings yet'
          }
          description={
            localSearch || statusFilter || paymentStatusFilter || dateFrom || dateTo
              ? 'Try clearing search keywords or resetting status filters.'
              : 'New tourist reservations and booking inquiries will appear here as they arrive.'
          }
          action={
            localSearch || statusFilter || paymentStatusFilter || dateFrom || dateTo ? (
              <button
                type="button"
                onClick={resetFilters}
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
              Reservations Queue
            </h2>
            <span className="text-xs text-gray-500 dark:text-zinc-400 font-medium">
              {pagination.total || bookings.length} booking{(pagination.total || bookings.length) !== 1 ? 's' : ''}
            </span>
          </div>

          <div className="rounded-md bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 shadow-xs overflow-hidden">
            {/* Mobile Card List (< lg) */}
            <div className="lg:hidden divide-y divide-gray-100 dark:divide-zinc-800">
              {bookings.map((b) => {
                const serviceTitle =
                  b.service_name ||
                  b.service?.name ||
                  b.items?.[0]?.item_name ||
                  b.place?.name ||
                  b.business?.name ||
                  'Tour Service';

                return (
                  <div key={b.id} className="p-4 space-y-3 hover:bg-gray-50/60 dark:hover:bg-zinc-800/30 transition-colors">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/50 text-[#003E83] dark:text-blue-400 border border-blue-100 dark:border-blue-900/40">
                          #{b.booking_reference || b.id}
                        </span>
                        <Badge variant={getStatusBadgeVariant(b.status)}>
                          {b.status}
                        </Badge>
                        {b.payment_status === 'paid' ? (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400">
                            Paid
                          </span>
                        ) : b.payment_status === 'refunded' ? (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-400">
                            Refunded
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400">
                            {b.payment_status || 'Unpaid'}
                          </span>
                        )}
                      </div>
                      <span className="text-sm font-bold text-gray-900 dark:text-white shrink-0">
                        ${Number(b.total_amount || b.total_price || 0).toFixed(2)}
                      </span>
                    </div>

                    <div className="space-y-1 text-xs">
                      <div className="font-semibold text-gray-900 dark:text-white">
                        {b.customer_name || 'Visitor'}
                        {(b.customer_email || b.customer_phone) && (
                          <span className="font-normal text-gray-500 dark:text-zinc-400 ml-1.5">
                            • {b.customer_email || b.customer_phone}
                          </span>
                        )}
                      </div>
                      <div className="text-gray-700 dark:text-zinc-300 font-medium">
                        {serviceTitle}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-gray-500 dark:text-zinc-400">
                        <span className="inline-flex items-center gap-1">
                          <Calendar size={12} className="text-gray-400 dark:text-zinc-500" />
                          {b.check_in_date || b.booking_date}
                          {b.check_out_date ? ` → ${b.check_out_date}` : b.booking_time ? ` @ ${b.booking_time}` : ''}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Users size={12} className="text-gray-400 dark:text-zinc-500" />
                          {b.guests_count || b.number_of_guests || 1} guest(s)
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-end pt-2 border-t border-gray-100 dark:border-zinc-800">
                      <TableActionGroup actions={getBookingActions(b)} />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table View (>= lg) */}
            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-gray-50/80 dark:bg-zinc-800/60 text-gray-500 dark:text-zinc-400 font-semibold border-b border-gray-200 dark:border-zinc-800 uppercase tracking-wider text-[11px]">
                  <tr>
                    <th className="py-3 px-4 sm:px-6 whitespace-nowrap">Reference</th>
                    <th className="py-3 px-4 whitespace-nowrap">Guest</th>
                    <th className="py-3 px-4 whitespace-nowrap">Service & Schedule</th>
                    <th className="py-3 px-4 whitespace-nowrap">Payment</th>
                    <th className="py-3 px-4 whitespace-nowrap">Status</th>
                    <th className="py-3 px-4 sm:px-6 text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-zinc-800 text-gray-700 dark:text-zinc-300">
                  {bookings.map((b) => {
                    const guestName = b.customer_name || 'Visitor';
                    const serviceTitle =
                      b.service_name ||
                      b.service?.name ||
                      b.items?.[0]?.item_name ||
                      b.place?.name ||
                      b.business?.name ||
                      'Tour Service';

                    return (
                      <tr key={b.id} className="hover:bg-gray-50/70 dark:hover:bg-zinc-800/50 transition-colors">
                        <td className="py-3.5 px-4 sm:px-6 whitespace-nowrap">
                          <span className="inline-flex items-center font-mono text-xs font-bold px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/50 text-[#003E83] dark:text-blue-400 border border-blue-100 dark:border-blue-900/40">
                            #{b.booking_reference || b.id}
                          </span>
                          {b.booking_type && (
                            <div className="text-[10px] text-gray-400 dark:text-zinc-500 uppercase font-semibold mt-1">
                              {b.booking_type}
                            </div>
                          )}
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-full bg-gray-100 dark:bg-zinc-800 text-gray-700 dark:text-zinc-300 flex items-center justify-center font-bold text-xs uppercase shrink-0">
                              {guestName.charAt(0)}
                            </div>
                            <div className="min-w-0">
                              <div className="font-semibold text-gray-900 dark:text-white truncate max-w-[160px]">
                                {guestName}
                              </div>
                              <div className="text-[11px] text-gray-400 dark:text-zinc-500 flex items-center gap-1 mt-0.5 truncate max-w-[160px]">
                                <Mail size={11} className="shrink-0" />
                                <span className="truncate">{b.customer_email || b.customer_phone || 'Direct Customer'}</span>
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-gray-900 dark:text-white max-w-[220px] truncate" title={serviceTitle}>
                            {serviceTitle}
                          </div>
                          <div className="flex items-center gap-2 text-[11px] text-gray-500 dark:text-zinc-400 mt-0.5 whitespace-nowrap">
                            <span>{b.check_in_date || b.booking_date}</span>
                            {(b.check_out_date || b.booking_time) && (
                              <span>• {b.check_out_date ? `To ${b.check_out_date}` : b.booking_time}</span>
                            )}
                            <span>• {b.guests_count || b.number_of_guests || 1} guest(s)</span>
                          </div>
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="font-bold text-gray-900 dark:text-white">
                            ${Number(b.total_amount || b.total_price || 0).toFixed(2)}
                          </div>
                          <div className="mt-0.5">
                            {b.payment_status === 'paid' ? (
                              <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold uppercase bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400">
                                Paid
                              </span>
                            ) : b.payment_status === 'refunded' ? (
                              <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold uppercase bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-400">
                                Refunded
                              </span>
                            ) : (
                              <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold uppercase bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400">
                                {b.payment_status || 'Unpaid'}
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <Badge variant={getStatusBadgeVariant(b.status)}>
                            {b.status}
                          </Badge>
                        </td>

                        <td className="py-3.5 px-4 sm:px-6 text-right whitespace-nowrap">
                          <TableActionGroup actions={getBookingActions(b)} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {pagination.last_page > 1 && (
              <div className="px-4 sm:px-6 pb-4">
                <Pagination
                  currentPage={pagination.current_page}
                  lastPage={pagination.last_page}
                  total={pagination.total}
                  perPage={pagination.per_page}
                  onPageChange={(p) => {
                    setPage(p);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                />
              </div>
            )}
          </div>
        </div>
      )}

      {/* Booking Details Modal */}
      {activeBooking && (
        <ModalPortal onClose={() => setActiveBooking(null)}>
          <div
            className="fixed inset-0 z-[9990] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
            onClick={() => setActiveBooking(null)}
          >
          <div
            className="bg-white dark:bg-zinc-900 rounded-md shadow-2xl border border-gray-200 dark:border-zinc-800 max-w-lg w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-gray-200 dark:border-zinc-800">
              <div>
                <span className="text-xs font-mono font-bold text-gray-400 dark:text-zinc-500">
                  #{activeBooking.booking_reference || activeBooking.id}
                </span>
                <h3 className="text-base font-bold text-gray-900 dark:text-white">
                  Booking Details
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveBooking(null)}
                className="p-1.5 rounded-md text-gray-400 dark:text-zinc-500 hover:text-gray-600 dark:hover:text-zinc-200 hover:bg-gray-100 dark:hover:bg-zinc-800 transition cursor-pointer shrink-0"
                aria-label="Close booking details"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-md bg-gray-50 dark:bg-zinc-800/60 border border-gray-200/70 dark:border-zinc-700/60">
                <div className="min-w-0">
                  <span className="text-gray-400 dark:text-zinc-500 text-[11px] block">Customer Name</span>
                  <span className="font-semibold text-gray-900 dark:text-white">
                    {activeBooking.customer_name || 'Visitor'}
                  </span>
                </div>
                <div className="min-w-0">
                  <span className="text-gray-400 dark:text-zinc-500 text-[11px] block">Contact</span>
                  <span className="font-semibold text-gray-900 dark:text-white break-all">
                    {activeBooking.customer_email || activeBooking.customer_phone || '—'}
                  </span>
                </div>
                <div className="min-w-0">
                  <span className="text-gray-400 dark:text-zinc-500 text-[11px] block">Service Offering</span>
                  <span className="font-semibold text-gray-900 dark:text-white">
                    {activeBooking.service_name || activeBooking.service?.name || activeBooking.items?.[0]?.item_name || activeBooking.place?.name || 'Tour Offering'}
                  </span>
                </div>
                <div className="min-w-0">
                  <span className="text-gray-400 dark:text-zinc-500 text-[11px] block">Party Size</span>
                  <span className="font-semibold text-gray-900 dark:text-white">
                    {activeBooking.guests_count || activeBooking.number_of_guests || 1} guest(s)
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-md bg-gray-50 dark:bg-zinc-800/60 border border-gray-200/70 dark:border-zinc-700/60">
                <div className="min-w-0">
                  <span className="text-gray-400 dark:text-zinc-500 text-[11px] block">Booking Date</span>
                  <span className="font-semibold text-gray-900 dark:text-white">
                    {activeBooking.check_in_date || activeBooking.booking_date}{' '}
                    {activeBooking.check_out_date
                      ? `→ ${activeBooking.check_out_date}`
                      : activeBooking.booking_time
                        ? `@ ${activeBooking.booking_time}`
                        : ''}
                  </span>
                </div>
                <div className="min-w-0">
                  <span className="text-gray-400 dark:text-zinc-500 text-[11px] block">Total Amount</span>
                  <span className="font-bold text-gray-900 dark:text-white text-sm">
                    ${Number(activeBooking.total_amount || activeBooking.total_price || 0).toFixed(2)}
                  </span>
                </div>
                <div className="min-w-0">
                  <span className="text-gray-400 dark:text-zinc-500 text-[11px] block mb-0.5">Status</span>
                  <Badge variant={getStatusBadgeVariant(activeBooking.status)}>
                    {activeBooking.status}
                  </Badge>
                </div>
                <div className="min-w-0">
                  <span className="text-gray-400 dark:text-zinc-500 text-[11px] block">Payment Status</span>
                  <span className="font-medium text-gray-700 dark:text-zinc-300 capitalize">
                    {activeBooking.payment_status || 'unpaid'}
                  </span>
                </div>
                <div className="min-w-0">
                  <span className="text-gray-400 dark:text-zinc-500 text-[11px] block">Assigned Staff</span>
                  <span className="font-semibold text-gray-900 dark:text-white">
                    {activeBooking.assignments?.[0]
                      ? `${activeBooking.assignments[0].staff_user?.name || activeBooking.assignments[0].staff?.name || 'Staff Member'} (${(activeBooking.assignments[0].assignment_role || 'staff').replace('_', ' ')})`
                      : 'Unassigned'}
                  </span>
                </div>
                {activeBooking.status === 'confirmed' && (
                  <div className="min-w-0">
                    <span className="text-gray-400 dark:text-zinc-500 text-[11px] block mb-0.5">Check-in Status</span>
                    <span className={`inline-flex px-2 py-0.5 rounded-md border text-[11px] font-semibold capitalize ${getOperationalStatusStyle(activeBooking.operational_status || 'ready')}`}>
                      {(activeBooking.operational_status || 'ready').replace(/_/g, ' ')}
                    </span>
                  </div>
                )}
              </div>

              {activeBooking.special_requests && (
                <div className="p-3.5 rounded-md bg-gray-50 dark:bg-zinc-800/60 border border-gray-200/70 dark:border-zinc-700/60">
                  <span className="text-gray-400 dark:text-zinc-500 text-[11px] block mb-0.5">Special Requests & Notes</span>
                  <p className="text-gray-700 dark:text-zinc-300 leading-relaxed">
                    {activeBooking.special_requests}
                  </p>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-gray-200 dark:border-zinc-800">
              <button
                type="button"
                onClick={() => setSelectedBookingForVoucher(activeBooking)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-gray-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:bg-gray-50 dark:hover:bg-zinc-700 text-gray-700 dark:text-zinc-200 font-bold text-xs transition cursor-pointer shadow-xs"
                title="Print Official Customer Voucher & Pass"
              >
                <Printer size={13} />
                <span>Print Voucher</span>
              </button>
              {activeBooking.status === 'pending' && (
                <>
                  <button
                    type="button"
                    onClick={() => handleConfirm(activeBooking.id)}
                    className="px-3.5 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-xs transition cursor-pointer"
                  >
                    Confirm Booking
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReject(activeBooking.id)}
                    className="px-3.5 py-1.5 rounded-md border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-medium transition cursor-pointer"
                  >
                    Decline
                  </button>
                </>
              )}
              {activeBooking.status === 'confirmed' && (
                <button
                  type="button"
                  onClick={() => handleComplete(activeBooking.id)}
                  className="px-3.5 py-1.5 rounded-md bg-[#003E83] hover:bg-[#002e62] text-white font-medium text-xs transition cursor-pointer"
                >
                  Mark Completed
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveBooking(null)}
                className="px-3.5 py-1.5 rounded-md border border-gray-200 dark:border-zinc-700 text-gray-700 dark:text-zinc-300 hover:bg-gray-50 dark:hover:bg-zinc-800 text-xs font-medium transition cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
        </ModalPortal>
      )}

      {/* QR Scanner Modal */}
      <QrScannerModal
        isOpen={isQrScannerOpen}
        onClose={() => setIsQrScannerOpen(false)}
        onScanSuccess={() => fetchBookings(page, false, true)}
      />

      {/* Staff Assignment Modal */}
      {assigningBooking && (
        <ModalPortal onClose={() => setAssigningBooking(null)}>
          <div
            onClick={() => setAssigningBooking(null)}
            className="fixed inset-0 z-[9990] flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm animate-alert-backdrop"
          >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-md bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 shadow-2xl p-6 space-y-4 text-xs max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between gap-2 border-b border-gray-200 dark:border-zinc-800 pb-3">
              <div className="flex items-center gap-2 min-w-0">
                <UserPlus size={16} className="text-[#003E83] dark:text-blue-400 shrink-0" />
                <h3 className="text-sm font-black text-gray-900 dark:text-white truncate">
                  Assign Staff to #{assigningBooking.booking_reference}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setAssigningBooking(null)}
                className="p-1.5 rounded-md text-gray-400 dark:text-zinc-500 hover:text-gray-600 dark:hover:text-zinc-200 hover:bg-gray-100 dark:hover:bg-zinc-800 transition cursor-pointer shrink-0"
                aria-label="Close staff modal"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSubmitAssignment} className="space-y-3.5">
              <div>
                <label className="block font-bold text-gray-700 dark:text-zinc-300 mb-1">
                  Select Team Member <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <select
                    required
                    value={selectedStaffId}
                    onChange={(e) => setSelectedStaffId(e.target.value)}
                    className="appearance-none w-full pl-3 pr-8 py-2 rounded-md bg-gray-50 dark:bg-zinc-800 border border-gray-200 dark:border-zinc-700 text-gray-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-[#003E83] dark:focus:ring-blue-500 cursor-pointer transition"
                  >
                    <option value="">Choose Staff Member</option>
                    {staffList.map((s) => (
                      <option key={s.id} value={s.user_id || s.id}>
                        {s.user?.name || s.name} ({(s.business_role || s.role || 'staff').replace('_', ' ')})
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={14} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 dark:text-zinc-500" />
                </div>
              </div>

              <div>
                <label className="block font-bold text-gray-700 dark:text-zinc-300 mb-1">
                  Assignment Role
                </label>
                <div className="relative">
                  <select
                    value={assignmentRole}
                    onChange={(e) => setAssignmentRole(e.target.value)}
                    className="appearance-none w-full pl-3 pr-8 py-2 rounded-md bg-gray-50 dark:bg-zinc-800 border border-gray-200 dark:border-zinc-700 text-gray-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-[#003E83] dark:focus:ring-blue-500 cursor-pointer transition"
                  >
                    <option value="tour_guide">Tour Guide</option>
                    <option value="driver">Driver / Chauffeur</option>
                    <option value="hotel_staff">Hotel Concierge</option>
                    <option value="restaurant_staff">Restaurant Server</option>
                    <option value="service_host">Lead Host</option>
                  </select>
                  <ChevronDown size={14} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 dark:text-zinc-500" />
                </div>
              </div>

              <div>
                <label className="block font-bold text-gray-700 dark:text-zinc-300 mb-1">
                  Operational Notes & Instructions
                </label>
                <textarea
                  rows={2}
                  value={assignmentNotes}
                  onChange={(e) => setAssignmentNotes(e.target.value)}
                  placeholder="e.g. Meet at hotel lobby at 8:00 AM sharp with Angkor Pass..."
                  className="w-full px-3 py-2 rounded-md bg-gray-50 dark:bg-zinc-800 border border-gray-200 dark:border-zinc-700 text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-zinc-500 focus:outline-none focus:ring-1 focus:ring-[#003E83] dark:focus:ring-blue-500 transition resize-none leading-relaxed"
                />
              </div>

              <div className="pt-2 border-t border-gray-100 dark:border-zinc-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAssigningBooking(null)}
                  className="px-3.5 py-1.5 rounded-md text-xs font-medium text-gray-700 dark:text-zinc-300 hover:bg-gray-100 dark:hover:bg-zinc-800 border border-gray-200 dark:border-zinc-700 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingAssignment || !selectedStaffId}
                  className="px-4 py-1.5 rounded-md bg-[#003E83] hover:bg-[#002e62] text-white font-bold transition shadow-xs disabled:opacity-50 cursor-pointer"
                >
                  {isSubmittingAssignment ? 'Assigning...' : 'Confirm Assignment'}
                </button>
              </div>
            </form>
          </div>
        </div>
        </ModalPortal>
      )}

      {/* Check-in / Operational Status Modal */}
      {checkInBooking && (
        <ModalPortal onClose={() => setCheckInBooking(null)}>
          <div
            onClick={() => setCheckInBooking(null)}
            className="fixed inset-0 z-[9990] flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm animate-alert-backdrop"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-md bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 shadow-2xl p-6 space-y-4 text-xs"
            >
              <div className="flex items-center justify-between gap-2 border-b border-gray-200 dark:border-zinc-800 pb-3">
                <div className="flex items-center gap-2 min-w-0">
                  <ClipboardCheck size={16} className="text-[#003E83] dark:text-blue-400 shrink-0" />
                  <h3 className="text-sm font-black text-gray-900 dark:text-white truncate">
                    Update Check-in Status #{checkInBooking.booking_reference || checkInBooking.id}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setCheckInBooking(null)}
                  className="p-1.5 rounded-md text-gray-400 dark:text-zinc-500 hover:text-gray-600 dark:hover:text-zinc-200 hover:bg-gray-100 dark:hover:bg-zinc-800 transition cursor-pointer shrink-0"
                  aria-label="Close check-in modal"
                >
                  <X size={16} />
                </button>
              </div>

              <form onSubmit={handleSubmitCheckIn} className="space-y-4">
                <div className="grid grid-cols-2 gap-2">
                  {OPERATIONAL_STATUS_OPTIONS.map((opt) => {
                    const isSelected = selectedOperationalStatus === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setSelectedOperationalStatus(opt.value)}
                        className={`px-3 py-2 rounded-md border text-xs font-semibold transition cursor-pointer text-left ${
                          isSelected
                            ? `${getOperationalStatusStyle(opt.value)} ring-2 ring-[#003E83]/30 dark:ring-blue-500/40`
                            : 'border-gray-200 dark:border-zinc-700 bg-gray-50 dark:bg-zinc-800 text-gray-700 dark:text-zinc-300 hover:bg-gray-100 dark:hover:bg-zinc-700'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>

                <div className="pt-2 border-t border-gray-100 dark:border-zinc-800 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setCheckInBooking(null)}
                    className="px-3.5 py-1.5 rounded-md text-xs font-medium text-gray-700 dark:text-zinc-300 hover:bg-gray-100 dark:hover:bg-zinc-800 border border-gray-200 dark:border-zinc-700 transition cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isUpdatingCheckIn}
                    className="px-4 py-1.5 rounded-md bg-[#003E83] hover:bg-[#002e62] text-white font-bold transition shadow-xs disabled:opacity-50 cursor-pointer"
                  >
                    {isUpdatingCheckIn ? 'Updating...' : 'Save Check-in Status'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Refund Review Modal */}
      {reviewingRefundBooking && (
        <ModalPortal onClose={() => setReviewingRefundBooking(null)}>
          <div
            onClick={() => setReviewingRefundBooking(null)}
            className="fixed inset-0 z-[9990] flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm animate-alert-backdrop"
          >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-md bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 shadow-2xl p-6 space-y-4 text-xs max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between gap-2 border-b border-gray-200 dark:border-zinc-800 pb-3">
              <div className="flex items-center gap-2 min-w-0">
                <AlertTriangle size={18} className="text-purple-600 shrink-0" />
                <h3 className="text-base font-black text-gray-900 dark:text-white truncate">
                  Review Tourist Cancellation Refund
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setReviewingRefundBooking(null)}
                className="p-1.5 rounded-md text-gray-400 dark:text-zinc-500 hover:text-gray-600 dark:hover:text-zinc-200 hover:bg-gray-100 dark:hover:bg-zinc-800 transition cursor-pointer shrink-0"
                aria-label="Close refund modal"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-3 bg-purple-50 dark:bg-purple-950/30 rounded-md border border-purple-200 dark:border-purple-800/40 space-y-2 text-slate-700 dark:text-zinc-300">
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Booking Ref:</span>
                <span className="font-mono font-bold text-slate-900 dark:text-white">{reviewingRefundBooking.booking_reference}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Customer:</span>
                <span className="font-bold">{reviewingRefundBooking.customer_name}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Paid Amount:</span>
                <span className="font-bold text-emerald-600">${Number(reviewingRefundBooking.paid_amount || reviewingRefundBooking.total_amount).toFixed(2)} USD</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Est. Refundable Amount:</span>
                <span className="font-extrabold text-purple-700 dark:text-purple-400 text-sm">
                  ${Number(reviewingRefundBooking.refundable_amount || reviewingRefundBooking.paid_amount || 0).toFixed(2)} USD
                </span>
              </div>
              {reviewingRefundBooking.refunds?.[0]?.reason && (
                <div className="pt-2 border-t border-purple-200 dark:border-purple-800">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block mb-0.5">Customer Claim Reason:</span>
                  <p className="italic">{reviewingRefundBooking.refunds[0].reason}</p>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="block font-bold text-gray-700 dark:text-zinc-300">
                Rejection Reason (Required only if declining refund)
              </label>
              <textarea
                rows={2}
                value={refundRejectionReason}
                onChange={(e) => setRefundRejectionReason(e.target.value)}
                placeholder="Explain why this refund is declined (e.g. service was already delivered or cancelled less than 24h)..."
                className="w-full px-3 py-2 rounded-md bg-gray-50 dark:bg-zinc-800 border border-gray-200 dark:border-zinc-700 text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-zinc-500 focus:outline-none focus:ring-1 focus:ring-[#003E83] dark:focus:ring-blue-500 transition resize-none leading-relaxed"
              />
            </div>

            <div className="pt-3 border-t border-gray-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setReviewingRefundBooking(null)}
                className="px-3 py-1.5 rounded-md text-gray-500 dark:text-zinc-400 hover:text-gray-700 dark:hover:text-zinc-200 hover:bg-gray-100 dark:hover:bg-zinc-800 transition cursor-pointer"
              >
                Close
              </button>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={isSubmittingRefund}
                  onClick={() => handleReviewRefundDecision('reject')}
                  className="px-3.5 py-1.5 rounded-md bg-rose-600 hover:bg-rose-700 text-white font-bold transition shadow-xs disabled:opacity-50 cursor-pointer"
                >
                  Decline Refund
                </button>
                <button
                  type="button"
                  disabled={isSubmittingRefund}
                  onClick={() => handleReviewRefundDecision('approve')}
                  className="px-4 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white font-bold transition shadow-xs disabled:opacity-50 cursor-pointer"
                >
                  {isSubmittingRefund ? 'Processing...' : 'Approve Refund'}
                </button>
              </div>
            </div>
          </div>
        </div>
        </ModalPortal>
      )}

      {/* Booking Voucher & QR Pass Modal */}
      {selectedBookingForVoucher && (
        <BookingVoucherModal
          booking={selectedBookingForVoucher}
          onClose={() => setSelectedBookingForVoucher(null)}
        />
      )}
    </div>
  );
}
