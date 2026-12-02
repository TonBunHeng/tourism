import { useState, useEffect, useCallback, useMemo } from 'react';
import { Link, useNavigate, useOutletContext } from 'react-router-dom';
import {
  CalendarCheck,
  Clock,
  CheckCircle2,
  DollarSign,
  Star,
  ChevronRight,
  Plus,
  Calendar,
  Users,
  Store,
  Package,
  BarChart3,
  TrendingUp,
  TrendingDown,
  MessageSquare,
  Eye,
  XCircle
} from 'lucide-react';
import businessOwnerService from '../../services/businessOwnerService';
import { useAlert } from '../../context/AlertContext';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import Badge from '../../components/common/Badge';
import EmptyState from '../../components/common/EmptyState';
import TableActionGroup from '../../components/common/TableActionGroup';
import useRealtimeSync from '../../hooks/useRealtimeSync';
import realtimeHub from '../../utils/realtimeHub';
import {
  normalizeTrendItems,
  buildMonotoneSplinePath,
  getNearestChartIndex,
  getNiceYAxis,
  formatCompactAxisLabel,
} from '../../utils/chartTrends';

function BookingStatusDonut({ stats }) {
  const [hoveredIdx, setHoveredIdx] = useState(null);
  const confirmed = Number(stats?.confirmed) || 0;
  const completed = Number(stats?.completed) || 0;
  const pending = Number(stats?.pending) || 0;
  const cancelled = Number(stats?.cancelled) || 0;
  const totalCount = confirmed + completed + pending + cancelled;
  const safeTotal = totalCount || 1;

  const data = [
    { label: 'Confirmed', count: confirmed, color: '#10b981', pct: Math.round((confirmed / safeTotal) * 100) },
    { label: 'Completed', count: completed, color: '#2563eb', pct: Math.round((completed / safeTotal) * 100) },
    { label: 'Pending', count: pending, color: '#f59e0b', pct: Math.round((pending / safeTotal) * 100) },
    { label: 'Cancelled', count: cancelled, color: '#f43f5e', pct: Math.round((cancelled / safeTotal) * 100) },
  ];

  const nonZero = data.filter((d) => d.count > 0);
  const radius = 66;
  const circumference = 2 * Math.PI * radius;
  const gap = nonZero.length > 1 ? 3 : 0;
  let cumulative = 0;

  const slices = nonZero.map((seg, i) => {
    const strokeLen = (seg.count / safeTotal) * circumference;
    const visLen = Math.max(1, strokeLen - gap);
    const slice = {
      ...seg,
      idx: i,
      strokeDasharray: `${visLen} ${circumference - visLen}`,
      strokeDashoffset: -cumulative,
    };
    cumulative += strokeLen;
    return slice;
  });

  return (
    <div className="flex flex-col items-center gap-5">
      <div className="relative w-44 h-44 shrink-0 flex items-center justify-center select-none">
        <svg viewBox="0 0 180 180" className="w-full h-full overflow-visible">
          <g transform="rotate(-90 90 90)">
            {slices.length === 0 ? (
              <circle
                cx="90"
                cy="90"
                r={radius}
                fill="none"
                stroke="currentColor"
                strokeWidth="22"
                className="text-gray-100 dark:text-zinc-800"
              />
            ) : (
              slices.map((seg) => {
                const isHovered = hoveredIdx === seg.idx;
                return (
                  <circle
                    key={seg.label}
                    cx="90"
                    cy="90"
                    r={radius}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth={isHovered ? 26 : 22}
                    strokeDasharray={seg.strokeDasharray}
                    strokeDashoffset={seg.strokeDashoffset}
                    opacity={hoveredIdx !== null && !isHovered ? 0.45 : 1}
                    className="cursor-pointer transition-all duration-200"
                    onMouseEnter={() => setHoveredIdx(seg.idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                  />
                );
              })
            )}
          </g>
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
          <span className="text-2xl font-black text-gray-900 dark:text-white leading-none">
            {totalCount}
          </span>
          <span className="text-[10px] uppercase font-bold text-gray-400 dark:text-zinc-500 mt-1">
            Bookings
          </span>
        </div>
        {hoveredIdx !== null && slices[hoveredIdx] && (
          <div className="absolute -top-2 right-0 z-20 pointer-events-none bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-700 px-2.5 py-1 rounded-md shadow-md text-[11px] whitespace-nowrap">
            <span className="font-bold text-gray-900 dark:text-white">{slices[hoveredIdx].label}: </span>
            <span className="font-semibold text-[#003E83] dark:text-blue-400">
              {slices[hoveredIdx].count} ({slices[hoveredIdx].pct}%)
            </span>
          </div>
        )}
      </div>

      <div className="w-full grid grid-cols-2 gap-x-4 gap-y-2 pt-2 border-t border-gray-100 dark:border-zinc-800">
        {data.map((seg, i) => (
          <div key={i} className="flex items-center justify-between text-xs">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: seg.color }} />
              <span className="text-gray-600 dark:text-zinc-300 font-medium truncate">{seg.label}</span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="font-bold text-gray-900 dark:text-white">{seg.count}</span>
              <span className="text-[11px] text-gray-400 dark:text-zinc-500 w-8 text-right">{seg.pct}%</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function DashboardPerformanceChart({ items = [] }) {
  const [hoveredIdx, setHoveredIdx] = useState(null);

  if (!items || items.length === 0) {
    return (
      <div className="h-56 flex items-center justify-center text-xs text-gray-400 dark:text-zinc-500">
        No performance records available.
      </div>
    );
  }

  const seriesList = [
    { key: 'revenue', label: 'Gross Revenue ($)', color: '#10b981', axis: 'right', format: (v) => `$${Number(v).toLocaleString()}` },
    { key: 'guests', label: 'Guest Traffic', color: '#8b5cf6', axis: 'left', format: (v) => `${Number(v).toLocaleString()} guests` },
    { key: 'bookings', label: 'Bookings', color: '#2563eb', axis: 'left', format: (v) => `${Number(v).toLocaleString()} bookings` },
  ];

  const width = 760;
  const height = 240;
  const left = 36;
  const right = 48;
  const top = 16;
  const bottom = 36;
  const chartHeight = height - top - bottom;
  const chartWidth = width - left - right;

  const maxCount = Math.max(0, ...items.map((it) => Math.max(Number(it.guests) || 0, Number(it.bookings) || 0)));
  const countAxis = getNiceYAxis(maxCount, false, 4);
  const countAxisMax = Math.max(1, countAxis.max);

  const maxRev = Math.max(0, ...items.map((it) => Number(it.revenue) || 0));
  const revAxis = getNiceYAxis(maxRev, true, 4);
  const revAxisMax = Math.max(1, revAxis.max);

  const tickFractions = [0, 0.25, 0.5, 0.75, 1];

  const getX = (index) =>
    items.length === 1 ? left + chartWidth / 2 : left + (index / (items.length - 1)) * chartWidth;

  const seriesPoints = seriesList.map((s) => {
    const axisMax = s.axis === 'right' ? revAxisMax : countAxisMax;
    const pts = items.map((item, idx) => {
      const value = Math.max(0, Number(item[s.key]) || 0);
      return {
        x: getX(idx),
        y: top + chartHeight - (value / axisMax) * chartHeight,
        value,
        label: item.label || item.month || item.date || '',
      };
    });
    const linePath = buildMonotoneSplinePath(pts);
    const areaPath =
      pts.length > 1
        ? `${linePath} L ${pts[pts.length - 1].x.toFixed(1)} ${(top + chartHeight).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(top + chartHeight).toFixed(1)} Z`
        : '';
    return { ...s, pts, linePath, areaPath };
  });

  const rawLabels = items.map((item) => item.label || item.month || item.date || '');
  const labels = rawLabels.map((fullLabel, idx) => ({
    x: getX(idx),
    fullLabel,
    label: formatCompactAxisLabel(fullLabel, idx, rawLabels),
  }));

  return (
    <div className="space-y-3 select-none">
      <div className="h-60 sm:h-64 w-full relative">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-full w-full overflow-visible chart-reveal cursor-crosshair"
          role="img"
          aria-label="Business Performance Traffic Chart"
          onMouseMove={(e) => setHoveredIdx(getNearestChartIndex(e, items.length, left, right, width))}
          onMouseLeave={() => setHoveredIdx(null)}
        >
          <defs>
            {seriesList.map((s) => (
              <linearGradient key={s.key} id={`dash-mix-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={s.color} stopOpacity="0.18" />
                <stop offset="95%" stopColor={s.color} stopOpacity="0.01" />
              </linearGradient>
            ))}
          </defs>

          {/* Horizontal Dashed Gridlines + Left (Count) & Right (Revenue $) Y-Axes */}
          {tickFractions.map((frac, tickIdx) => {
            const y = top + chartHeight - frac * chartHeight;
            const countTick = countAxis.ticks[tickIdx] ?? Math.round(frac * countAxisMax);
            const revTick = revAxis.ticks[tickIdx] ?? Math.round(frac * revAxisMax);
            return (
              <g key={frac}>
                <line
                  x1={left}
                  y1={y}
                  x2={width - right}
                  y2={y}
                  className="stroke-gray-200 dark:stroke-zinc-800"
                  strokeDasharray="3 3"
                />
                <text x={left - 8} y={y + 3.5} textAnchor="end" className="fill-gray-400 dark:fill-zinc-500 text-[11px] font-mono">
                  {countTick}
                </text>
                <text x={width - right + 8} y={y + 3.5} textAnchor="start" className="fill-emerald-600/80 dark:fill-emerald-400/80 text-[11px] font-mono">
                  ${revTick.toLocaleString()}
                </text>
              </g>
            );
          })}

          {/* Smooth Area Fills, Curves & Data Points for All 3 Series */}
          {seriesPoints.map((s) => (
            <g key={s.key}>
              {s.areaPath && <path d={s.areaPath} fill={`url(#dash-mix-${s.key})`} className="chart-smooth-path" />}
              {s.pts.length > 1 ? (
                <path
                  d={s.linePath}
                  fill="none"
                  stroke={s.color}
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="chart-smooth-path"
                />
              ) : s.pts.length === 1 && (
                <circle cx={s.pts[0].x} cy={s.pts[0].y} r="5" className="fill-white dark:fill-zinc-900" stroke={s.color} strokeWidth="2.5" />
              )}
              {s.pts.map((pt, ptIdx) => (
                <circle
                  key={`${s.key}-dot-${ptIdx}`}
                  cx={pt.x}
                  cy={pt.y}
                  r={hoveredIdx === ptIdx ? 4.5 : 2.75}
                  className="fill-white dark:fill-zinc-900 transition-all duration-150"
                  stroke={s.color}
                  strokeWidth={hoveredIdx === ptIdx ? 2.25 : 1.75}
                />
              ))}
            </g>
          ))}

          {/* Hover Crosshair & X-Axis Labels */}
          {labels.map((item, index) => {
            const isHovered = hoveredIdx === index;
            return (
              <g key={index}>
                {isHovered && (
                  <line x1={item.x} y1={top} x2={item.x} y2={top + chartHeight} stroke="currentColor" className="text-gray-300 dark:text-zinc-700" strokeWidth="1" />
                )}
                <text
                  x={item.x}
                  y={height - 12}
                  textAnchor="middle"
                  className={`text-[11px] transition-colors duration-150 ${isHovered ? 'fill-gray-900 dark:fill-white font-bold' : 'fill-gray-500 dark:fill-zinc-400 font-medium'}`}
                >
                  {item.label}
                </text>
              </g>
            );
          })}
        </svg>

        {hoveredIdx !== null && items[hoveredIdx] && (
          <div
            className="absolute z-20 pointer-events-none bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-700 p-2.5 rounded-md shadow-md text-xs space-y-1 min-w-[160px] max-w-[calc(100%-1rem)] transition-all duration-150 ease-out"
            style={{ left: `${Math.min(56, Math.max(4, (hoveredIdx / Math.max(1, items.length - 1)) * 100))}%`, top: '6px' }}
          >
            <div className="font-bold text-gray-900 dark:text-white border-b border-gray-100 dark:border-zinc-800 pb-1">
              {labels[hoveredIdx].fullLabel}
            </div>
            {seriesPoints.map((s) => (
              <div key={s.key} className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-1.5 text-gray-600 dark:text-zinc-300">
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: s.color }} />
                  <span>{s.key === 'revenue' ? 'Revenue:' : s.key === 'guests' ? 'Guests:' : 'Bookings:'}</span>
                </span>
                <span className="font-bold" style={{ color: s.color }}>
                  {s.format(s.pts[hoveredIdx].value)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Centered Multi-Series Legend matching Attempt Traffic Over Time */}
      <div className="flex items-center justify-center gap-4 sm:gap-6 flex-wrap text-xs font-medium">
        {seriesList.map((s) => (
          <span key={s.key} className="inline-flex items-center gap-1.5" style={{ color: s.color }}>
            <span className="inline-flex items-center">
              <span className="w-2.5 h-0.5" style={{ backgroundColor: s.color }} />
              <span className="w-2 h-2 rounded-full border-2 bg-white dark:bg-zinc-900" style={{ borderColor: s.color }} />
              <span className="w-2.5 h-0.5" style={{ backgroundColor: s.color }} />
            </span>
            <span>{s.label}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

export default function BusinessDashboard() {
  const { selectedBusiness } = useOutletContext();
  const navigate = useNavigate();
  const { showSuccess, showError, showConfirm } = useAlert();

  const [bookingStats, setBookingStats] = useState(null);
  const [recentBookings, setRecentBookings] = useState([]);
  const [recentReviews, setRecentReviews] = useState([]);
  const [businessStats, setBusinessStats] = useState(null);
  const [reportsData, setReportsData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  const loadDashboardData = useCallback(async (isSilent = false) => {
    if (!isSilent) setIsLoading(true);
    try {
      const bizParams = selectedBusiness?.id ? { business_id: selectedBusiness.id } : {};
      const [statsRes, bookingsRes, reportsRes] = await Promise.allSettled([
        businessOwnerService.getBookingStatistics(bizParams),
        businessOwnerService.getBookings({ ...bizParams, per_page: 5 }),
        businessOwnerService.getReports({
          ...bizParams,
          timeframe: 'all_time',
        }),
      ]);

      if (statsRes.status === 'fulfilled' && statsRes.value?.success) {
        setBookingStats(statsRes.value.data);
      }

      if (bookingsRes.status === 'fulfilled' && bookingsRes.value?.success) {
        const list = bookingsRes.value.data?.bookings || bookingsRes.value.data || [];
        setRecentBookings(Array.isArray(list) ? list : []);
      }

      if (reportsRes.status === 'fulfilled' && reportsRes.value?.success) {
        setReportsData(reportsRes.value.data);
      }

      if (selectedBusiness?.id) {
        const [bizStatsRes, revRes] = await Promise.allSettled([
          businessOwnerService.getStatistics(selectedBusiness.id),
          businessOwnerService.getReviews(selectedBusiness.id),
        ]);

        if (bizStatsRes.status === 'fulfilled' && bizStatsRes.value?.success) {
          setBusinessStats(bizStatsRes.value.data);
        }

        if (revRes.status === 'fulfilled' && revRes.value?.success) {
          const rList = revRes.value.data?.reviews || revRes.value.data || [];
          setRecentReviews(Array.isArray(rList) ? rList.slice(0, 3) : []);
        }
      }
    } catch (err) {
      console.warn('Error loading business dashboard data:', err);
    } finally {
      if (!isSilent) setIsLoading(false);
    }
  }, [selectedBusiness]);

  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

  // Real-Time Background Synchronization without page refresh
  useRealtimeSync(
    () => loadDashboardData(true),
    15000,
    ['booking_updated', 'review_updated', 'business_updated', 'payment_updated', 'payout_updated', 'refund_updated', 'notification_received']
  );

  const handleConfirmBooking = async (id) => {
    try {
      const res = await businessOwnerService.confirmBooking(id);
      if (res?.success) {
        showSuccess('Reservation has been confirmed! Customer notification dispatched.');
        loadDashboardData(true);
        realtimeHub.emit('booking_updated', { bookingId: id, status: 'confirmed' });
      }
    } catch (err) {
      showError(err.message || 'Failed to confirm booking.');
    }
  };

  const handleRejectBooking = async (id) => {
    const confirmed = await showConfirm({
      title: 'Reject Reservation',
      message: 'Decline this customer booking request?',
      confirmText: 'Reject Booking',
      type: 'danger',
    });
    if (!confirmed) return;

    try {
      const res = await businessOwnerService.rejectBooking(id, 'Service capacity full');
      if (res?.success) {
        showSuccess('Reservation has been declined.');
        loadDashboardData(true);
        realtimeHub.emit('booking_updated', { bookingId: id, status: 'rejected' });
      }
    } catch (err) {
      showError(err.message || 'Failed to reject booking.');
    }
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

  const isVerified = selectedBusiness?.verification_status === 'approved';

  const trends = useMemo(() => {
    if (reportsData?.trends && reportsData.trends.length > 0) {
      return normalizeTrendItems(reportsData.trends, 12);
    }
    if (businessStats?.chart_data && businessStats.chart_data.length > 0) {
      return businessStats.chart_data.map((c) => ({
        label: c.month,
        revenue: c.revenue,
        bookings: c.bookings,
        guests: c.bookings * 2,
      }));
    }
    return [
      { label: 'Jan 26', revenue: 0, bookings: 0, guests: 0 },
      { label: 'Feb 26', revenue: 0, bookings: 0, guests: 0 },
      { label: 'Mar 26', revenue: 0, bookings: 0, guests: 0 },
      { label: 'Apr 26', revenue: 0, bookings: 0, guests: 0 },
      { label: 'May 26', revenue: 0, bookings: 0, guests: 0 },
      { label: 'Jun 26', revenue: bookingStats?.total_revenue || 0, bookings: bookingStats?.total_bookings || 0, guests: (bookingStats?.total_bookings || 0) * 2 },
    ];
  }, [reportsData, businessStats, bookingStats]);

  const pipelineStats = useMemo(() => {
    const summary = reportsData?.summary || {};
    const confirmed = Number(bookingStats?.confirmed_bookings ?? bookingStats?.confirmed ?? summary.confirmed_bookings ?? 0);
    const completed = Number(bookingStats?.completed_bookings ?? bookingStats?.completed ?? summary.completed_bookings ?? 0);
    const pending = Number(bookingStats?.pending_bookings ?? bookingStats?.pending ?? summary.pending_bookings ?? 0);
    const cancelled =
      Number(bookingStats?.cancelled_bookings ?? bookingStats?.cancelled ?? summary.cancelled_bookings ?? 0) +
      Number(summary.rejected_bookings ?? 0);
    const total = Number(
      bookingStats?.total_bookings ?? bookingStats?.total ?? summary.total_bookings ?? (confirmed + completed + pending + cancelled)
    );
    const totalRevenue = Number(bookingStats?.total_revenue ?? summary.total_revenue ?? businessStats?.total_revenue ?? 0);

    return { confirmed, completed, pending, cancelled, total, totalRevenue };
  }, [bookingStats, reportsData, businessStats]);

  const fulfillmentRate = useMemo(() => {
    const { confirmed, completed, total } = pipelineStats;
    const denom = Math.max(1, total || confirmed + completed);
    return Math.min(100, Math.round(((confirmed + completed) / denom) * 100));
  }, [pipelineStats]);

  // Primary Platform KPIs (matching tourism-admin DashboardStats)
  const statsCards = [
    {
      title: 'Total Bookings',
      value: pipelineStats.total || recentBookings.length,
      subtext: `${pipelineStats.confirmed} confirmed • ${pipelineStats.pending} pending`,
      change: 'Active Queue',
      trend: 'up',
      icon: CalendarCheck,
      color: 'text-blue-600 dark:text-blue-400',
      bg: 'bg-blue-50 dark:bg-blue-950/40',
    },
    {
      title: 'Pending Actions',
      value: pipelineStats.pending,
      subtext: 'Requires confirmation or review',
      change: pipelineStats.pending > 0 ? `${pipelineStats.pending} pending` : 'All clear',
      trend: pipelineStats.pending > 0 ? 'up' : 'down',
      icon: Clock,
      color: 'text-amber-600 dark:text-amber-400',
      bg: 'bg-amber-50 dark:bg-amber-950/40',
    },
    {
      title: 'Gross Revenue',
      value: `$${pipelineStats.totalRevenue.toLocaleString()}`,
      subtext: 'Across completed customer bookings',
      change: '+100%',
      trend: 'up',
      icon: DollarSign,
      color: 'text-emerald-600 dark:text-emerald-400',
      bg: 'bg-emerald-50 dark:bg-emerald-950/40',
    },
    {
      title: 'Customer Rating',
      value: `${Number(reportsData?.ratings_breakdown?.average_rating ?? selectedBusiness?.rating ?? 0) > 0 ? Number(reportsData?.ratings_breakdown?.average_rating ?? selectedBusiness?.rating).toFixed(1) : '5.0'} / 5`,
      subtext: reportsData?.ratings_breakdown?.total_reviews
        ? `Based on ${reportsData.ratings_breakdown.total_reviews} verified reviews`
        : 'Based on verified customer feedback',
      change: reportsData?.ratings_breakdown?.total_reviews ? `${reportsData.ratings_breakdown.total_reviews} reviews` : 'Rated',
      trend: 'up',
      icon: Star,
      color: 'text-yellow-500 dark:text-yellow-400',
      bg: 'bg-yellow-50 dark:bg-yellow-950/40',
    },
  ];

  // Quick module shortcuts
  const shortcuts = [
    { name: 'Bookings Queue', path: '/business/bookings', icon: CalendarCheck, color: 'text-blue-600 dark:text-blue-400', bg: 'bg-blue-50 dark:bg-blue-950/40', desc: 'Process guest reservations' },
    { name: 'Listings & Services', path: '/business/listings', icon: Package, color: 'text-indigo-600 dark:text-indigo-400', bg: 'bg-indigo-50 dark:bg-indigo-950/40', desc: 'Offerings & promotions' },
    { name: 'Operating Hours', path: '/business/availability', icon: Clock, color: 'text-amber-600 dark:text-amber-400', bg: 'bg-amber-50 dark:bg-amber-950/40', desc: 'Weekly schedule & hours' },
    { name: 'Customer Reviews', path: '/business/reviews', icon: Star, color: 'text-purple-600 dark:text-purple-400', bg: 'bg-purple-50 dark:bg-purple-950/40', desc: 'Feedback & guest replies' },
    { name: 'Sales & Reports', path: '/business/reports', icon: BarChart3, color: 'text-emerald-600 dark:text-emerald-400', bg: 'bg-emerald-50 dark:bg-emerald-950/40', desc: 'Financial CSV statements' },
    { name: 'Business Profile', path: '/business/profile', icon: Store, color: 'text-cyan-600 dark:text-cyan-400', bg: 'bg-cyan-50 dark:bg-cyan-950/40', desc: 'Identity & verification' },
  ];

  return (
    <div className="flex flex-col">
      {/* Header Section (matching tourism-admin DashboardHeader) */}
      <div className="mb-6 md:mb-8">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white tracking-tight">
                Business Dashboard
              </h1>
              {isVerified ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/60">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Verified Business
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[11px] font-semibold bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800/60">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                  {selectedBusiness?.verification_status || 'Pending Verification'}
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm text-gray-500 dark:text-zinc-400 mt-1">
              {selectedBusiness
                ? `${selectedBusiness.name} — Real-time reservations queue, operations, and revenue overview.`
                : 'Manage your commercial listings, reservations queue, and sales reports.'}
            </p>
          </div>

          {/* Action Controls */}
          <div className="flex items-center gap-2.5 self-start sm:self-auto">
            <Link
              to="/business/listings"
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#003E83] hover:bg-[#002e62] text-white text-xs sm:text-sm font-medium shadow-xs transition-colors cursor-pointer"
            >
              <Plus size={16} />
              <span>Add Service</span>
            </Link>
            <Link
              to="/business/profile"
              className="flex items-center gap-1.5 px-3.5 py-2 border border-gray-200 dark:border-zinc-700 rounded-md bg-white dark:bg-zinc-800 hover:bg-gray-50 dark:hover:bg-zinc-700/60 text-gray-700 dark:text-zinc-200 text-xs sm:text-sm font-medium shadow-xs transition-colors cursor-pointer"
            >
              <span>Edit Profile</span>
            </Link>
          </div>
        </div>
      </div>

      {/* KPI Stats Grid (Row of 4 Cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6 sm:mb-8">
        {statsCards.map((stat, idx) => {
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
                <div
                  className={`flex items-center gap-0.5 text-xs font-semibold shrink-0 ml-2 ${
                    stat.trend === 'up' ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {stat.trend === 'down' ? <TrendingDown className="w-3.5 h-3.5" /> : <TrendingUp className="w-3.5 h-3.5" />}
                  <span>{stat.change}</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Executive Business Performance Charts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6 sm:mb-8">
        {/* Left (2 cols): Revenue & Booking Trends */}
        <div className="lg:col-span-2 bg-white dark:bg-zinc-900 rounded-md border border-gray-200 dark:border-zinc-800 shadow-xs p-4 sm:p-5 flex flex-col justify-between">
          <div>
            <div className="pb-3.5 border-b border-gray-100 dark:border-zinc-800">
              <div className="flex items-center gap-2">
                <TrendingUp size={16} className="text-[#003E83] dark:text-blue-400" />
                <h3 className="text-sm sm:text-base font-bold text-gray-900 dark:text-white">
                  Business Performance Trajectory
                </h3>
              </div>
              <p className="text-xs text-gray-500 dark:text-zinc-400 mt-0.5">
                Combined guest traffic, reservation volume, and gross revenue across monthly cycles
              </p>
            </div>

            <div className="pt-4">
              <DashboardPerformanceChart items={trends} />
            </div>
          </div>

          <div className="pt-3 mt-2 border-t border-gray-100 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-xs text-gray-500 dark:text-zinc-400">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>Real-time updated verified booking records</span>
            </span>
            <Link
              to="/business/reports"
              className="text-[#003E83] dark:text-blue-400 font-semibold hover:underline flex items-center gap-1 shrink-0"
            >
              <span>Detailed Financial Statements</span>
              <ChevronRight size={13} />
            </Link>
          </div>
        </div>

        {/* Right (1 col): Reservation Status & Fulfillment Health */}
        <div className="bg-white dark:bg-zinc-900 rounded-md border border-gray-200 dark:border-zinc-800 shadow-xs p-4 sm:p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 pb-3.5 border-b border-gray-100 dark:border-zinc-800">
              <div className="flex items-center gap-2 min-w-0">
                <BarChart3 size={16} className="text-[#003E83] dark:text-blue-400 shrink-0" />
                <h3 className="text-sm sm:text-base font-bold text-gray-900 dark:text-white truncate">
                  Booking Pipeline Health
                </h3>
              </div>
              <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-0.5 rounded-md border border-emerald-200 dark:border-emerald-800/60 shrink-0">
                {fulfillmentRate}% Success
              </span>
            </div>

            <div className="py-4">
              <BookingStatusDonut stats={pipelineStats} />
            </div>
          </div>

          {/* Action Needed Card if there are pending bookings */}
          {pipelineStats.pending > 0 ? (
            <Link
              to="/business/bookings"
              className="mt-3 p-3 rounded-md bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 flex items-center justify-between text-amber-800 dark:text-amber-300 text-xs font-medium hover:bg-amber-100 dark:hover:bg-amber-900/40 transition group"
            >
              <div className="flex items-center gap-2">
                <Clock size={15} className="text-amber-600 dark:text-amber-400 shrink-0 animate-pulse" />
                <span>
                  <strong>{pipelineStats.pending} pending</strong> awaiting confirmation
                </span>
              </div>
              <ChevronRight size={14} className="group-hover:translate-x-0.5 transition-transform shrink-0" />
            </Link>
          ) : (
            <div className="mt-3 p-2.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 flex items-center gap-2 text-emerald-800 dark:text-emerald-300 text-xs font-medium">
              <CheckCircle2 size={15} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>All reservations are processed and up to date!</span>
            </div>
          )}
        </div>
      </div>

      {/* Main Operations Split: Recent Bookings & Reviews */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recent Customer Bookings Table */}
        <div className="lg:col-span-2 bg-white dark:bg-zinc-900 rounded-md border border-gray-200 dark:border-zinc-800 shadow-xs p-4 sm:p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 pb-3.5 border-b border-gray-100 dark:border-zinc-800 mb-3">
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-bold text-gray-900 dark:text-white">
                  Recent Customer Bookings
                </h3>
                <p className="text-xs text-gray-500 dark:text-zinc-400 mt-0.5">
                  Latest reservation requests requiring confirmation or processing
                </p>
              </div>
              <Link
                to="/business/bookings"
                className="text-xs font-semibold text-[#003E83] dark:text-blue-400 hover:underline flex items-center gap-1 shrink-0"
              >
                <span>View All Bookings</span>
                <ChevronRight size={14} />
              </Link>
            </div>

            {isLoading ? (
              <div className="py-12">
                <LoadingSpinner text="Loading bookings queue..." />
              </div>
            ) : recentBookings.length === 0 ? (
              <EmptyState
                icon={CalendarCheck}
                title="No bookings received yet"
                description="When travelers book your experiences or reserve with your business, they will appear here in real time."
              />
            ) : (
              <div className="divide-y divide-gray-100 dark:divide-zinc-800">
                {recentBookings.map((b) => (
                  <div key={b.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span className="text-[11px] font-mono font-bold text-gray-500 dark:text-zinc-400">
                          #{b.booking_reference || b.id}
                        </span>
                        <Badge variant={getStatusBadgeVariant(b.status)}>
                          {b.status}
                        </Badge>
                        <span className="text-xs font-semibold text-gray-800 dark:text-zinc-200 truncate">
                          {b.customer_name || 'Guest Explorer'}
                        </span>
                      </div>
                      <div className="text-xs font-medium text-gray-900 dark:text-white truncate">
                        {b.service?.name || b.place?.name || b.business?.name || 'Tourism Service Offering'}
                      </div>
                      <div className="text-[11px] text-gray-500 dark:text-zinc-400 mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span className="flex items-center gap-1">
                          <Calendar size={12} className="text-gray-400 dark:text-zinc-500 shrink-0" />
                          <span>{b.booking_date}</span>
                        </span>
                        <span className="flex items-center gap-1">
                          <Users size={12} className="text-gray-400 dark:text-zinc-500 shrink-0" />
                          <span>{b.guests_count || 1} guest(s)</span>
                        </span>
                        {b.total_amount && (
                          <span className="font-semibold text-gray-800 dark:text-zinc-200">
                            ${Number(b.total_amount).toFixed(2)}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <TableActionGroup
                        actions={[
                          {
                            key: 'view',
                            label: 'View Booking Details',
                            icon: Eye,
                            tone: 'purple',
                            onClick: () => navigate('/business/bookings'),
                          },
                          ...(b.status === 'pending'
                            ? [
                                {
                                  key: 'confirm',
                                  label: 'Confirm Booking',
                                  icon: CheckCircle2,
                                  tone: 'blue',
                                  menuTone: 'success',
                                  onClick: () => handleConfirmBooking(b.id),
                                },
                                {
                                  key: 'reject',
                                  label: 'Decline Booking',
                                  icon: XCircle,
                                  tone: 'danger',
                                  menuTone: 'danger',
                                  onClick: () => handleRejectBooking(b.id),
                                },
                              ]
                            : []),
                        ]}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Customer Feedback & Ratings Summary */}
        <div className="bg-white dark:bg-zinc-900 rounded-md border border-gray-200 dark:border-zinc-800 shadow-xs p-4 sm:p-5 flex flex-col justify-between space-y-4">
          <div>
            <div className="flex items-center justify-between gap-2 pb-3.5 border-b border-gray-100 dark:border-zinc-800 mb-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <MessageSquare size={16} className="text-[#003E83] dark:text-blue-400 shrink-0" />
                  <h3 className="text-sm sm:text-base font-bold text-gray-900 dark:text-white truncate">
                    Customer Feedback
                  </h3>
                </div>
                <p className="text-xs text-gray-500 dark:text-zinc-400 mt-0.5 truncate">
                  Recent guest ratings and review comments
                </p>
              </div>
              <Link
                to="/business/reviews"
                className="text-xs font-semibold text-[#003E83] dark:text-blue-400 hover:underline flex items-center gap-1 shrink-0"
              >
                <span>All Reviews</span>
                <ChevronRight size={14} />
              </Link>
            </div>

            {isLoading ? (
              <div className="py-12">
                <LoadingSpinner text="Loading customer reviews..." />
              </div>
            ) : recentReviews.length === 0 ? (
              <div className="py-8 px-4 text-center flex flex-col items-center justify-center">
                <div className="w-10 h-10 rounded-full bg-amber-50 dark:bg-amber-950/40 text-amber-500 dark:text-amber-400 flex items-center justify-center mb-2.5">
                  <Star size={18} />
                </div>
                <p className="text-xs font-semibold text-gray-800 dark:text-zinc-200">
                  No customer reviews recorded yet
                </p>
                <p className="text-[11px] text-gray-500 dark:text-zinc-400 mt-1 max-w-[220px]">
                  Verified ratings and feedback from travelers will appear here.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {recentReviews.map((r) => {
                  const reviewerName = r.user?.name || r.user_name || 'Customer';
                  const hasReply = Boolean(r.owner_reply || r.reply || r.replies?.length);
                  return (
                    <div
                      key={r.id}
                      className="p-3 rounded-md bg-gray-50/80 dark:bg-zinc-800/60 border border-gray-200/80 dark:border-zinc-700/60 text-xs space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="w-7 h-7 rounded-full bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-700 text-gray-700 dark:text-zinc-300 flex items-center justify-center font-bold text-[11px] uppercase shrink-0">
                            {reviewerName.charAt(0)}
                          </div>
                          <div className="min-w-0">
                            <span className="font-semibold text-gray-900 dark:text-white block truncate">
                              {reviewerName}
                            </span>
                            {(r.date || r.created_at) && (
                              <span className="text-[10px] text-gray-400 dark:text-zinc-500 block">
                                {r.date || new Date(r.created_at).toLocaleDateString()}
                              </span>
                            )}
                          </div>
                        </div>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/40 border border-amber-200/70 dark:border-amber-800/60 text-amber-600 dark:text-amber-400 font-bold text-[11px] shrink-0">
                          <Star size={11} className="fill-amber-400 text-amber-400" />
                          <span>{Number(r.rating || 5).toFixed(1)}</span>
                        </span>
                      </div>
                      {r.comment && (
                        <p className="text-gray-600 dark:text-zinc-300 line-clamp-2 leading-relaxed">
                          {r.comment}
                        </p>
                      )}
                      {hasReply && (
                        <div className="flex items-center gap-1 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 pt-0.5">
                          <CheckCircle2 size={11} />
                          <span>Replied</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Feedback Footer */}
          <div className="pt-3 border-t border-gray-100 dark:border-zinc-800 flex items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 text-gray-500 dark:text-zinc-400">
              <Star size={13} className="fill-amber-400 text-amber-400 shrink-0" />
              <span>
                <strong className="text-gray-800 dark:text-zinc-200">
                  {Number(reportsData?.ratings_breakdown?.average_rating ?? selectedBusiness?.rating ?? 0) > 0
                    ? Number(reportsData?.ratings_breakdown?.average_rating ?? selectedBusiness?.rating).toFixed(1)
                    : '5.0'} / 5
                </strong>{' '}
                avg ({reportsData?.ratings_breakdown?.total_reviews ?? recentReviews.length} reviews)
              </span>
            </span>
            <Link
              to="/business/reviews"
              className="text-[#003E83] dark:text-blue-400 font-semibold hover:underline flex items-center gap-1 shrink-0"
            >
              <span>Manage Replies</span>
              <ChevronRight size={13} />
            </Link>
          </div>
        </div>
      </div>

      {/* Quick Actions / Shortcuts Grid (Moved to under) */}
      <div className="mt-6 sm:mt-8">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-400 dark:text-zinc-500 mb-3 px-1">
          Quick Management Shortcuts
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {shortcuts.map((sc, index) => {
            const Icon = sc.icon;
            return (
              <Link
                key={index}
                to={sc.path}
                className="bg-white dark:bg-zinc-900 rounded-md p-3.5 border border-gray-200 dark:border-zinc-800 shadow-xs hover:border-blue-400 dark:hover:border-blue-500 transition-all flex flex-col items-start group"
              >
                <div className={`p-2 rounded-md ${sc.bg} mb-2.5 transition-transform group-hover:scale-105`}>
                  <Icon className={`w-4 h-4 ${sc.color}`} />
                </div>
                <span className="text-xs font-bold text-gray-900 dark:text-white group-hover:text-[#003E83] dark:group-hover:text-blue-400 transition-colors">
                  {sc.name}
                </span>
                <span className="text-[10px] text-gray-500 dark:text-zinc-400 line-clamp-1 mt-0.5">
                  {sc.desc}
                </span>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
