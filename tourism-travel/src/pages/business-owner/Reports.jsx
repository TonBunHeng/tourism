import { useState, useEffect, useCallback } from 'react';
import useRealtimeSync from '../../hooks/useRealtimeSync';
import { useOutletContext } from 'react-router-dom';
import {
  DollarSign,
  CalendarCheck,
  Users,
  TrendingUp,
  ChevronDown,
  BarChart3,
  FileSpreadsheet
} from 'lucide-react';
import businessOwnerService from '../../services/businessOwnerService';
import { useAlert } from '../../context/AlertContext';
import LoadingSpinner, { CircularSpinner } from '../../components/common/LoadingSpinner';
import SalesAnalyticsChart from '../../components/business/SalesAnalyticsChart';
import { exportBusinessReportToExcel } from '../../utils/exportBusinessReport';

function ReportColumnChart({ items, color, ariaLabel }) {
  if (!items.length) {
    return (
      <div className="h-56 flex items-center justify-center text-xs text-gray-400 dark:text-zinc-500">
        No data available for this timeframe.
      </div>
    );
  }

  const width = 640;
  const height = 240;
  const left = 42;
  const right = 12;
  const top = 18;
  const bottom = 42;
  const chartHeight = height - top - bottom;
  const chartWidth = width - left - right;
  const maxValue = Math.max(1, ...items.map((item) => Number(item.value) || 0));
  const axisMax = Math.max(1, Math.ceil(maxValue / 4) * 4);
  const slotWidth = chartWidth / items.length;
  const barWidth = Math.min(34, slotWidth * 0.58);
  const ticks = [0, axisMax / 2, axisMax];

  return (
    <div className="h-56 w-full select-none">
      <svg viewBox={`0 0 ${width} ${height}`} className="h-full w-full" role="img" aria-label={ariaLabel}>
        {ticks.map((tick) => {
          const y = top + chartHeight - (tick / axisMax) * chartHeight;
          return (
            <g key={tick}>
              <line
                x1={left}
                y1={y}
                x2={width - right}
                y2={y}
                className="stroke-gray-200 dark:stroke-zinc-800"
                strokeDasharray={tick === 0 ? undefined : '3 4'}
              />
              <text x={left - 8} y={y + 4} textAnchor="end" className="fill-gray-400 dark:fill-zinc-500 text-[11px]">
                {Math.round(tick)}
              </text>
            </g>
          );
        })}
        {items.map((item, index) => {
          const value = Math.max(0, Number(item.value) || 0);
          const barHeight = (value / axisMax) * chartHeight;
          const x = left + slotWidth * index + (slotWidth - barWidth) / 2;
          const y = top + chartHeight - barHeight;
          return (
            <g key={`${item.label}-${index}`}>
              <title>{`${item.label}: ${value.toLocaleString()}`}</title>
              <rect x={x} y={y} width={barWidth} height={Math.max(value ? 2 : 0, barHeight)} rx="3" fill={item.color || color} />
              <text
                x={x + barWidth / 2}
                y={Math.max(top - 2, y - 6)}
                textAnchor="middle"
                className="fill-gray-700 dark:fill-zinc-300 text-[11px] font-semibold"
              >
                {value.toLocaleString()}
              </text>
              <text
                x={x + barWidth / 2}
                y={height - 14}
                textAnchor="middle"
                className="fill-gray-500 dark:fill-zinc-400 text-[10px]"
              >
                {item.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function ReportLineChart({ items, color = '#10b981', ariaLabel }) {
  if (!items || !items.length) {
    return (
      <div className="h-56 flex items-center justify-center text-xs text-gray-400 dark:text-zinc-500">
        No data available for this timeframe.
      </div>
    );
  }

  const width = 640;
  const height = 240;
  const left = 42;
  const right = 24;
  const top = 28;
  const bottom = 42;
  const chartHeight = height - top - bottom;
  const chartWidth = width - left - right;

  const maxValue = Math.max(1, ...items.map((item) => Number(item.value) || 0));
  const axisMax = Math.max(1, Math.ceil(maxValue / 4) * 4);
  const ticks = [0, axisMax / 2, axisMax];

  const points = items.map((item, index) => {
    const value = Math.max(0, Number(item.value) || 0);
    const x = items.length === 1 
      ? left + chartWidth / 2 
      : left + (index / (items.length - 1)) * chartWidth;
    const y = top + chartHeight - (value / axisMax) * chartHeight;
    return { x, y, value, label: item.label };
  });

  // Basic straight line path connecting each data point
  const linePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');

  return (
    <div className="h-56 w-full select-none">
      <svg viewBox={`0 0 ${width} ${height}`} className="h-full w-full overflow-visible" role="img" aria-label={ariaLabel}>
        {/* Horizontal Gridlines & Y-axis Labels */}
        {ticks.map((tick) => {
          const y = top + chartHeight - (tick / axisMax) * chartHeight;
          return (
            <g key={tick}>
              <line
                x1={left}
                y1={y}
                x2={width - right}
                y2={y}
                className="stroke-gray-200 dark:stroke-zinc-800"
                strokeDasharray={tick === 0 ? undefined : '3 4'}
              />
              <text x={left - 8} y={y + 4} textAnchor="end" className="fill-gray-400 dark:fill-zinc-500 text-[11px]">
                {Math.round(tick)}
              </text>
            </g>
          );
        })}

        {/* X-axis solid bottom baseline */}
        <line
          x1={left}
          y1={top + chartHeight}
          x2={width - right}
          y2={top + chartHeight}
          className="stroke-gray-200 dark:stroke-zinc-800"
        />

        {/* Basic Line Stroke (Clean, No Area Fill) */}
        {points.length > 1 && (
          <path
            d={linePath}
            fill="none"
            stroke={color}
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {/* Circular Data Points & Labels */}
        {points.map((p, index) => (
          <g key={`${p.label}-${index}`}>
            <title>{`${p.label}: ${p.value.toLocaleString()} guests`}</title>

            {/* Point Marker */}
            <circle
              cx={p.x}
              cy={p.y}
              r="4.5"
              fill="#ffffff"
              stroke={color}
              strokeWidth="2.5"
            />

            {/* Value Label above point */}
            <text
              x={p.x}
              y={Math.max(top - 4, p.y - 9)}
              textAnchor="middle"
              className="fill-emerald-700 dark:fill-emerald-400 text-[11px] font-bold"
            >
              {p.value.toLocaleString()}
            </text>

            {/* X-axis Label below point */}
            <text
              x={p.x}
              y={height - 14}
              textAnchor="middle"
              className="fill-gray-500 dark:fill-zinc-400 text-[10px] font-medium"
            >
              {p.label}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

export default function BusinessReports() {
  const { selectedBusiness, businesses = [], setSelectedBusiness } = useOutletContext();
  const { showSuccess, showError } = useAlert();

  const [timeframe, setTimeframe] = useState('all_time');
  const [reportData, setReportData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isExportingExcel, setIsExportingExcel] = useState(false);

  const fetchReports = useCallback((isSilent = false) => {
    if (!isSilent) setIsLoading(true);
    const params = { timeframe };
    if (selectedBusiness?.id) params.business_id = selectedBusiness.id;

    businessOwnerService
      .getReports(params)
      .then((res) => {
        if (res?.success) {
          setReportData(res.data);
        }
      })
      .catch((err) => {
        console.warn('Failed to load business reports:', err);
      })
      .finally(() => {
        if (!isSilent) setIsLoading(false);
      });
  }, [timeframe, selectedBusiness?.id]);

  useEffect(() => {
    fetchReports();
  }, [fetchReports]);

  useRealtimeSync(
    () => fetchReports(true),
    15000,
    ['booking_updated', 'payment_updated', 'payout_updated', 'refund_updated', 'review_updated']
  );

  // Handle Excel (.xlsx) Export
  const handleExportExcel = async () => {
    if (!reportData) {
      showError('Report dataset is still loading. Please wait a moment.');
      return;
    }

    setIsExportingExcel(true);
    try {
      exportBusinessReportToExcel({
        reportData,
        businessName: selectedBusiness?.name || 'AngkorVerses Business',
        timeframe,
      });
      showSuccess(
        'Excel workbook (.xlsx) downloaded successfully with complete financial statements.',
        'Excel Export Complete'
      );
    } catch (err) {
      console.error('Excel Export Error:', err);
      showError(err.message || 'Failed to generate Excel report file.');
    } finally {
      setIsExportingExcel(false);
    }
  };

  const summary = reportData?.summary || {};
  const topServices = reportData?.top_services || [];
  const rawStatusBreakdown =
    reportData?.booking_status_breakdown ||
    reportData?.status_breakdown ||
    reportData?.bookings_by_status ||
    {};
  const statusBreakdown = Array.isArray(rawStatusBreakdown)
    ? rawStatusBreakdown.reduce((counts, item) => {
        const status = String(item.status || '').toLowerCase();
        if (status) counts[status] = Number(item.count) || 0;
        return counts;
      }, {})
    : rawStatusBreakdown;

  const statsCards = [
    {
      title: 'Gross Revenue',
      value: `$${Number(
        summary.total_gross_revenue || summary.gross_revenue || summary.total_revenue || 0
      ).toLocaleString()}`,
      subtext: 'Completed & confirmed reservations',
      icon: DollarSign,
      color: 'text-emerald-600 dark:text-emerald-400',
      bg: 'bg-emerald-50 dark:bg-emerald-950/40',
    },
    {
      title: 'Total Bookings',
      value: (summary.total_bookings || 0).toLocaleString(),
      subtext: 'Across selected timeframe',
      icon: CalendarCheck,
      color: 'text-blue-600 dark:text-blue-400',
      bg: 'bg-blue-50 dark:bg-blue-950/40',
    },
    {
      title: 'Guests Served',
      value: (summary.guests_served || summary.total_guests || summary.visitors || 0).toLocaleString(),
      subtext: 'Unique party participants',
      icon: Users,
      color: 'text-purple-600 dark:text-purple-400',
      bg: 'bg-purple-50 dark:bg-purple-950/40',
    },
    {
      title: 'Avg Booking Value',
      value: `$${Number(summary.average_booking_value || summary.avg_value || 0).toFixed(2)}`,
      subtext: 'Revenue per confirmed reservation',
      icon: TrendingUp,
      color: 'text-amber-600 dark:text-amber-400',
      bg: 'bg-amber-50 dark:bg-amber-950/40',
    },
  ];

  const knownBookingStatuses = [
    { key: 'confirmed', label: 'Confirmed', color: '#10b981' },
    { key: 'completed', label: 'Completed', color: '#2563eb' },
    { key: 'pending', label: 'Pending', color: '#f59e0b' },
    { key: 'cancelled', label: 'Cancelled', color: '#f43f5e' },
    { key: 'rejected', label: 'Rejected', color: '#dc2626' },
    { key: 'refund_pending', label: 'Refund Review', color: '#a855f7' },
  ];
  const statusChartItems = [
    ...knownBookingStatuses.map((status) => ({
      label: status.label,
      value: Number(statusBreakdown[status.key]) || 0,
      color: status.color,
    })),
    ...Object.entries(statusBreakdown)
      .filter(([status]) => !knownBookingStatuses.some((known) => known.key === status))
      .map(([status, value]) => ({
        label: status.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase()),
        value: Number(value) || 0,
        color: '#64748b',
      })),
  ];
  const trafficChartItems = (reportData?.trends || []).map((period) => ({
    label: period.label || period.date || 'Period',
    value: Number(period.guest_visits ?? period.guests ?? 0) || 0,
  }));
  const totalGuestTraffic = trafficChartItems.reduce((sum, item) => sum + item.value, 0);

  return (
    <div className="flex flex-col">
      {/* Header Section (matching tourism-admin) */}
      <div className="mb-6 md:mb-8">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white tracking-tight">
              Sales & Performance Reports
            </h1>
            <p className="text-xs sm:text-sm text-gray-500 dark:text-zinc-400 mt-1">
              Track gross revenue, confirmed bookings, average ticket values, and download verified statements.
            </p>
          </div>

          <div className="flex items-center gap-2.5 self-start sm:self-auto">
            {/* Timeframe Selector */}
            <div className="relative">
              <select
                value={timeframe}
                onChange={(e) => setTimeframe(e.target.value)}
                className="appearance-none pl-3 pr-8 py-2 border border-gray-200 dark:border-zinc-700 rounded-md bg-white dark:bg-zinc-800 text-gray-900 dark:text-white text-xs sm:text-sm font-medium shadow-xs focus:outline-none focus:ring-1 focus:ring-[#003E83] cursor-pointer"
              >
                <option value="today">Today</option>
                <option value="this_week">This Week</option>
                <option value="this_month">This Month</option>
                <option value="this_year">This Year</option>
                <option value="all_time">All Time</option>
              </select>
              <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
            </div>

            {/* Export Excel Button */}
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={isExportingExcel}
              className="flex items-center gap-2 px-4 py-2 rounded-md bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs sm:text-sm font-semibold shadow-xs transition-colors cursor-pointer"
              title="Download full multi-sheet Excel spreadsheet (.xlsx)"
            >
              {isExportingExcel ? (
                <CircularSpinner size={16} className="text-white" />
              ) : (
                <FileSpreadsheet size={16} />
              )}
              <span>Export Excel</span>
            </button>
          </div>
        </div>
      </div>

      {isLoading ? (
        <div className="py-16">
          <LoadingSpinner text="Compiling financial report data..." />
        </div>
      ) : (
        <div className="space-y-6">
          {/* KPI Stats Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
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
                  </div>
                </div>
              );
            })}
          </div>

          {/* Interactive Balanced Analytics: Record Ingestion Velocity + System Health & Dataset Hub with Business Focus */}
          <SalesAnalyticsChart
            key={`${selectedBusiness?.id || 'all'}-${timeframe}`}
            trends={reportData?.trends || []}
            timeframe={timeframe}
            summary={summary}
            topServices={topServices}
            statusBreakdown={statusBreakdown}
            ratingsBreakdown={reportData?.ratings_breakdown || {}}
            selectedBusiness={selectedBusiness}
            businesses={businesses}
            onSelectBusiness={setSelectedBusiness}
          />

          {/* Reservation Status and Guest Traffic Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-zinc-900 rounded-md border border-gray-200 dark:border-zinc-800 shadow-xs p-4 sm:p-5 space-y-4">
              <div className="flex items-center gap-2 pb-3 border-b border-gray-100 dark:border-zinc-800">
                <BarChart3 size={16} className="text-[#003E83] dark:text-blue-400" />
                <h3 className="text-sm sm:text-base font-bold text-gray-900 dark:text-white">
                  Reservation Status Breakdown
                </h3>
              </div>
              <ReportColumnChart
                items={statusChartItems}
                color="#003E83"
                ariaLabel="Bar chart showing reservation counts by status"
              />
            </div>

            <div className="bg-white dark:bg-zinc-900 rounded-md border border-gray-200 dark:border-zinc-800 shadow-xs p-4 sm:p-5 space-y-4">
              <div className="flex items-center gap-2 pb-3 border-b border-gray-100 dark:border-zinc-800">
                <TrendingUp size={16} className="text-emerald-600 dark:text-emerald-400" />
                <h3 className="text-sm sm:text-base font-bold text-gray-900 dark:text-white">
                  Guest Traffic by {timeframe === 'all_time' ? 'Month' : timeframe.replace('this_', '')}
                </h3>
                <span className="ml-auto text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  {totalGuestTraffic.toLocaleString()} guests
                </span>
              </div>
              <ReportLineChart
                items={trafficChartItems}
                color="#10b981"
                ariaLabel="Basic line chart showing guest traffic over time"
              />
              <p className="text-[11px] text-gray-500 dark:text-zinc-400">
                Guest traffic is estimated from the guest count on each booking.
              </p>
            </div>
          </div>

          {/* Top Performing Services */}
          <div className="bg-white dark:bg-zinc-900 rounded-md border border-gray-200 dark:border-zinc-800 shadow-xs p-4 sm:p-5 space-y-4">
            <div className="flex items-center gap-2 pb-3 border-b border-gray-100 dark:border-zinc-800">
              <BarChart3 size={16} className="text-[#003E83] dark:text-blue-400" />
              <h3 className="text-sm sm:text-base font-bold text-gray-900 dark:text-white">
                Top Services & Revenue Share
              </h3>
            </div>
            {topServices.length === 0 ? (
              <div className="p-8 text-center text-xs text-gray-400 dark:text-zinc-500">
                No service breakdown available for this timeframe.
              </div>
            ) : (
              <div className="divide-y divide-gray-100 dark:divide-zinc-800">
                {topServices.map((svc, idx) => (
                  <div key={idx} className="py-2.5 flex items-center justify-between text-xs">
                    <div className="min-w-0 pr-3">
                      <div className="font-semibold text-gray-900 dark:text-white truncate">
                        {svc.name || svc.service_name || `Service #${idx + 1}`}
                      </div>
                      <div className="text-[11px] text-gray-400 dark:text-zinc-500">
                        {svc.bookings_count || svc.bookings || 0} reservations
                      </div>
                    </div>
                    <div className="text-right font-bold text-gray-900 dark:text-white">
                      ${Number(svc.revenue || 0).toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
