import { useState, useMemo } from 'react';
import {
  Calendar,
  Activity
} from 'lucide-react';

/**
 * Calculates human-friendly integer tick intervals for Y-axis (identical to ReportsAnalytics)
 */
function getNiceYAxis(maxValue, isCurrency = false) {
  if (maxValue <= 0) {
    return isCurrency
      ? { max: 100, ticks: [0, 25, 50, 75, 100] }
      : { max: 4, ticks: [0, 1, 2, 3, 4] };
  }
  if (!isCurrency && maxValue <= 2) {
    return { max: 4, ticks: [0, 1, 2, 3, 4] };
  }
  if (!isCurrency && maxValue <= 4) {
    return { max: 6, ticks: [0, 2, 4, 6] };
  }

  const targetSteps = 4;
  const rawStep = maxValue / targetSteps;
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const normalized = rawStep / magnitude;
  let niceStep = 1;
  if (normalized > 1) niceStep = 2;
  if (normalized > 2) niceStep = 2.5;
  if (normalized > 2.5) niceStep = 5;
  if (normalized > 5) niceStep = 10;

  let step = niceStep * magnitude;
  if (!isCurrency && step < 1) step = 1;
  const max = Math.ceil(maxValue / step) * step;
  const ticks = [];
  for (let val = 0; val <= max + 0.0001; val += step) {
    ticks.push(Math.round(val * 100) / 100);
  }
  return { max, step, ticks };
}

export default function SalesAnalyticsChart({
  trends = [],
  timeframe = 'this_month',
  summary = {},
  topServices = [],
  statusBreakdown = {},
  ratingsBreakdown = {},
  selectedBusiness = null,
  businesses = [],
  onSelectBusiness = null,
}) {
  const [reportsChartTab, setReportsChartTab] = useState('dataset'); // 'dataset' | 'health'
  const [hoveredBarIndex, setHoveredBarIndex] = useState(null);
  const [hoveredSliceIndex, setHoveredSliceIndex] = useState(null);

  // Timeframe display label matching ReportsAnalytics
  const timeframeLabel = useMemo(() => {
    switch (timeframe) {
      case 'today':
        return 'Day';
      case 'this_week':
        return 'Week';
      case 'this_month':
        return 'Month';
      case 'this_year':
        return 'Year';
      case 'all_time':
        return 'All Time';
      default:
        return 'Period';
    }
  }, [timeframe]);

  // Velocity Chart Subtitle matching ReportsAnalytics
  const velocitySubtitle = useMemo(() => {
    switch (timeframe) {
      case 'today':
        return 'Hourly distribution of active/published vs pending records';
      case 'this_week':
        return 'Daily distribution of active/published vs pending records';
      case 'this_month':
        return 'Weekly distribution of active/published vs pending records';
      case 'this_year':
      case 'all_time':
      default:
        return 'Monthly distribution of active/published vs pending records';
    }
  }, [timeframe]);

  // Aggregate monthly/daily trends cleanly (Weeks for Month, Months for Year, Days for Week)
  const monthlyData = useMemo(() => {
    if (!Array.isArray(trends) || trends.length === 0) {
      if (timeframe === 'this_month') {
        return ['Week 1', 'Week 2', 'Week 3', 'Week 4'].map((w, idx) => ({
          index: idx,
          month: w,
          active: 0,
          other: 0,
          recordsIngested: 0,
          revenue: 0,
          cumulative: 0,
        }));
      }
      if (timeframe === 'this_week') {
        return ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d, idx) => ({
          index: idx,
          month: d,
          active: 0,
          other: 0,
          recordsIngested: 0,
          revenue: 0,
          cumulative: 0,
        }));
      }
      if (timeframe === 'today') {
        return ['12 AM', '4 AM', '8 AM', '12 PM', '4 PM', '8 PM'].map((h, idx) => ({
          index: idx,
          month: h,
          active: 0,
          other: 0,
          recordsIngested: 0,
          revenue: 0,
          cumulative: 0,
        }));
      }
      const defaultMonths = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      return defaultMonths.map((m, idx) => ({
        index: idx,
        month: m,
        active: 0,
        other: 0,
        recordsIngested: 0,
        revenue: 0,
        cumulative: 0,
      }));
    }

    // When timeframe is 'this_month', aggregate 30 days into 4 clean weeks matching Admin
    if (timeframe === 'this_month') {
      const weeks = [
        { month: 'Week 1', active: 0, other: 0, recordsIngested: 0, revenue: 0 },
        { month: 'Week 2', active: 0, other: 0, recordsIngested: 0, revenue: 0 },
        { month: 'Week 3', active: 0, other: 0, recordsIngested: 0, revenue: 0 },
        { month: 'Week 4', active: 0, other: 0, recordsIngested: 0, revenue: 0 },
      ];

      trends.forEach((t, i) => {
        const totalBookings = Number(t.bookings || 0);
        const activeCount = Number(
          t.active !== undefined
            ? t.active
            : (t.confirmed || 0) + (t.completed || 0)
        );
        const pendingCount = Number(
          t.pending !== undefined
            ? t.pending
            : Math.max(0, totalBookings - activeCount)
        );
        const grossRev = Number(t.revenue || 0);

        let dayNum = i + 1;
        if (t.date) {
          const parsed = new Date(t.date);
          if (!isNaN(parsed.getTime())) dayNum = parsed.getDate();
        }
        const wIdx = Math.min(3, Math.max(0, Math.floor((dayNum - 1) / 7)));
        weeks[wIdx].active += activeCount;
        weeks[wIdx].other += pendingCount;
        weeks[wIdx].recordsIngested += totalBookings;
        weeks[wIdx].revenue += grossRev;
      });

      let cum = 0;
      return weeks.map((w, idx) => {
        cum += w.recordsIngested;
        return {
          index: idx,
          ...w,
          cumulative: cum,
        };
      });
    }

    // Default: map incoming trend items (e.g. 12 months for Year or 7 days for Week)
    let runningCum = 0;
    return trends.map((t, idx) => {
      const totalBookings = Number(t.bookings || 0);
      const activeCount = Number(
        t.active !== undefined
          ? t.active
          : (t.confirmed || 0) + (t.completed || 0)
      );
      const pendingCount = Number(
        t.pending !== undefined
          ? t.pending
          : Math.max(0, totalBookings - activeCount)
      );
      const grossRev = Number(t.revenue || 0);
      runningCum += totalBookings;

      return {
        index: idx,
        month: t.label || t.date || `P${idx + 1}`,
        active: activeCount,
        other: pendingCount,
        recordsIngested: totalBookings,
        revenue: Math.round(grossRev),
        cumulative: runningCum,
      };
    });
  }, [trends, timeframe]);

  // Statistics, Peak Month/Period, & Y-Axis Scale
  const { stats, barYAxis, peakPeriod } = useMemo(() => {
    const totalRecords = Number(summary.total_bookings || monthlyData.reduce((acc, d) => acc + d.recordsIngested, 0));
    const grossRevenue = Number(summary.total_revenue || summary.total_gross_revenue || monthlyData.reduce((acc, d) => acc + d.revenue, 0));
    const avgBookingVal = Number(summary.average_booking_value || (totalRecords > 0 ? grossRevenue / totalRecords : 0));

    // Peak Ingestion Period
    const sorted = [...monthlyData].sort((a, b) => b.recordsIngested - a.recordsIngested);
    const peak = sorted[0] && sorted[0].recordsIngested > 0 ? { name: sorted[0].month, count: sorted[0].recordsIngested } : { name: monthlyData[0]?.month || 'N/A', count: 0 };

    const maxBarCount = Math.max(0, ...monthlyData.map((d) => d.recordsIngested));
    const barAxis = getNiceYAxis(maxBarCount, false);

    return {
      stats: {
        totalRecords,
        grossRevenue,
        avgBookingVal,
      },
      barYAxis: barAxis,
      peakPeriod: peak,
    };
  }, [monthlyData, summary]);

  // Dataset Mix Breakdown for Business (Matching ReportsAnalytics color palette & filtering)
  const compositionData = useMemo(() => {
    // Aligned palette with ReportsAnalytics
    const fillColors = ['#003E83', '#06b6d4', '#10b981', '#f59e0b', '#a855f7'];

    const placesServices = Math.max(0, Number(topServices?.length || selectedBusiness?.services_count || 1));
    const bookings = Math.max(0, Number(summary?.total_bookings || 0));
    const guests = Math.max(0, Number(summary?.total_guests || summary?.guests_served || 0));
    const reviews = Math.max(0, Number(ratingsBreakdown?.total_reviews || selectedBusiness?.reviews_count || 0));
    const categories = selectedBusiness?.category ? 1 : Math.max(1, businesses.length);

    const raw = [
      { name: 'Places & Services', count: placesServices, fillColor: fillColors[0] },
      { name: 'Bookings & Orders', count: bookings, fillColor: fillColors[1] },
      { name: 'Guests & Accounts', count: guests, fillColor: fillColors[2] },
      { name: 'Ratings & Reviews', count: reviews, fillColor: fillColors[3] },
      { name: 'Categories & Tags', count: categories, fillColor: fillColors[4] },
    ];

    const total = raw.reduce((sum, item) => sum + item.count, 0) || 1;
    return raw.map((item) => ({
      ...item,
      percentage: Math.round((item.count / total) * 100),
    }));
  }, [topServices, selectedBusiness, summary, ratingsBreakdown, businesses]);

  // Operational Health Status Breakdown
  const statusBreakdownData = useMemo(() => {
    const active = Number(statusBreakdown?.confirmed || 0);
    const completed = Number(statusBreakdown?.completed || 0);
    const pending = Number(statusBreakdown?.pending || 0);
    const cancelled = Number(statusBreakdown?.cancelled || 0) + Number(statusBreakdown?.rejected || 0);

    const total = active + completed + pending + cancelled || 1;
    return [
      { name: 'Active / Published', count: active, percentage: Math.round((active / total) * 100), color: '#10b981' },
      { name: 'Completed / Fulfilled', count: completed, percentage: Math.round((completed / total) * 100), color: '#003E83' },
      { name: 'Pending / Review', count: pending, percentage: Math.round((pending / total) * 100), color: '#f59e0b' },
      { name: 'Cancelled / Archived', count: cancelled, percentage: Math.round((cancelled / total) * 100), color: '#f43f5e' },
    ];
  }, [statusBreakdown]);

  // Donut Operational Percentage
  const activePct = useMemo(() => {
    const activeAndComp = Number(statusBreakdown?.confirmed || 0) + Number(statusBreakdown?.completed || 0);
    const total = Number(summary?.total_bookings || 0);
    if (total === 0) return 100;
    return Math.round((activeAndComp / total) * 100);
  }, [statusBreakdown, summary]);

  // Total Donut Dataset Records
  const globalTotalRecords = useMemo(() => {
    return compositionData.reduce((acc, curr) => acc + curr.count, 0);
  }, [compositionData]);

  // Active items for Dataset Mix (filtering out count === 0 matching ReportsAnalytics line 512)
  const activeComposition = useMemo(() => {
    return compositionData.filter((item) => item.count > 0);
  }, [compositionData]);

  // Active items for Health Status
  const activeStatusItems = useMemo(() => {
    return statusBreakdownData;
  }, [statusBreakdownData]);

  // High-precision Circular Donut Segments using SVG Stroke Dasharray (Zero Distortion)
  const donutGeometry = useMemo(() => {
    const items = reportsChartTab === 'dataset'
      ? activeComposition.map((d) => ({ name: d.name, count: d.count, percentage: d.percentage, color: d.fillColor }))
      : activeStatusItems.filter((s) => s.count > 0).map((s) => ({ name: s.name, count: s.count, percentage: s.percentage, color: s.color }));

    const total = items.reduce((sum, d) => sum + d.count, 0);
    if (total <= 0) return { items: [], total: 0 };

    const R = 82.5; // Radius matching inner 65 and outer 100 ((65 + 100) / 2)
    const C = 2 * Math.PI * R; // Circumference ≈ 518.3628
    const gap = items.length > 1 ? 3.5 : 0; // Uniform 3.5px gap between arcs

    let accumulatedOffset = 0;
    const slices = items.map((item, idx) => {
      const fraction = item.count / total;
      const strokeLength = fraction * C;
      const visibleLength = Math.max(1, strokeLength - gap);
      const remaining = C - visibleLength;

      const sliceData = {
        ...item,
        index: idx,
        strokeDasharray: `${visibleLength} ${remaining}`,
        strokeDashoffset: -accumulatedOffset,
      };

      accumulatedOffset += strokeLength;
      return sliceData;
    });

    return { slices, total, circumference: C, radius: R };
  }, [reportsChartTab, activeComposition, activeStatusItems]);

  // SVG Geometry Dimensions for Column Chart
  const svgWidth = 560;
  const svgHeight = 220;
  const padLeft = 38;
  const padRight = 16;
  const padTop = 16;
  const padBottom = 28;
  const plotW = svgWidth - padLeft - padRight;
  const plotH = svgHeight - padTop - padBottom;
  const baseY = padTop + plotH;

  const barCount = monthlyData.length;
  const slotW = barCount > 0 ? plotW / barCount : plotW;
  const barW = 16; // Standard 16px bar width matching Recharts barSize={16} in ReportsAnalytics

  // Y coordinate calculation
  const getColY = (val, maxVal) => {
    const safeMax = maxVal > 0 ? maxVal : 1;
    const clamped = Math.min(safeMax, Math.max(0, val));
    return padTop + plotH - (clamped / safeMax) * plotH;
  };

  return (
    <div className="space-y-6 mb-8">
      {/* Balanced Side-by-Side Analytics Charts Grid (Matching ReportsAnalytics of Admin) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

        {/* ========================================================================= */}
        {/* CHART 1: Record Ingestion Velocity (Identical to Admin ReportsAnalytics)  */}
        {/* ========================================================================= */}
        <div className="bg-white dark:bg-zinc-900 rounded-md shadow-xs border border-gray-200 dark:border-zinc-800 p-4 sm:p-5 flex flex-col justify-between">
          <div>
            {/* Header: Title + Volume Badge */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3 pb-3 border-b border-gray-100 dark:border-zinc-800">
              <div>
                <h3 className="font-semibold text-sm md:text-base text-gray-900 dark:text-white flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-[#003E83] dark:text-blue-400" />
                  <span>Record Ingestion Velocity ({timeframeLabel})</span>
                </h3>
                <p className="text-xs text-gray-500 dark:text-zinc-400 mt-0.5">
                  {velocitySubtitle}
                </p>
              </div>
              <span className="text-[11px] font-semibold px-2.5 py-1 rounded-md border border-blue-100 dark:border-blue-900/50 bg-blue-50 dark:bg-blue-950/40 text-[#003E83] dark:text-blue-400 shrink-0 self-start sm:self-center">
                Total: {stats.totalRecords.toLocaleString()} Records
              </span>
            </div>

            {/* Clean Non-Wrapped Legend Under Title */}
            <div className="flex items-center gap-3 sm:gap-4 flex-wrap mb-3 text-xs text-gray-500 dark:text-zinc-400">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#10b981]" />
                <span>Active / Published</span>
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#003E83]" />
                <span>Pending / Review</span>
              </span>
            </div>

            {/* SVG Stacked Column Chart */}
            <div className="h-[250px] w-full relative select-none">
              <svg viewBox={`0 0 ${svgWidth} ${svgHeight}`} className="w-full h-full overflow-visible">
                {/* Horizontal Grid Lines */}
                {barYAxis.ticks.map((val, i) => {
                  const y = getColY(val, barYAxis.max);
                  return (
                    <g key={`bary-${i}`}>
                      <line
                        x1={padLeft}
                        y1={y}
                        x2={svgWidth - padRight}
                        y2={y}
                        stroke="currentColor"
                        strokeDasharray={val === 0 ? 'none' : '3 3'}
                        className={val === 0 ? 'text-gray-300 dark:text-zinc-700' : 'text-gray-200 dark:text-zinc-800'}
                        strokeWidth="1"
                        opacity={val === 0 ? 0.6 : 0.4}
                      />
                      <text
                        x={padLeft - 8}
                        y={y + 3.5}
                        textAnchor="end"
                        className="text-[10px] fill-gray-400 dark:fill-zinc-500 font-medium"
                      >
                        {val}
                      </text>
                    </g>
                  );
                })}

                {/* Stacked Columns with Hover Highlight Slot */}
                {monthlyData.map((d, i) => {
                  const colCenter = padLeft + (i + 0.5) * slotW;
                  const barX = colCenter - barW / 2;
                  const isHovered = hoveredBarIndex === i;

                  const activeH = (d.active / barYAxis.max) * plotH;
                  const otherH = (d.other / barYAxis.max) * plotH;
                  const totalH = activeH + otherH;

                  const activeY = baseY - activeH;
                  const otherY = baseY - totalH;

                  return (
                    <g
                      key={`col-${i}`}
                      className="cursor-pointer"
                      onMouseEnter={() => setHoveredBarIndex(i)}
                      onMouseLeave={() => setHoveredBarIndex(null)}
                    >
                      {/* Semi-transparent Recharts-style column hover cursor */}
                      <rect
                        x={colCenter - slotW / 2 + 2}
                        y={padTop}
                        width={slotW - 4}
                        height={plotH}
                        rx="3"
                        className={isHovered ? 'fill-gray-100/70 dark:fill-zinc-800/50' : 'fill-transparent'}
                      />

                      {/* Zero baseline indicator when no records ingested in slot */}
                      {d.recordsIngested === 0 && (
                        <rect
                          x={barX}
                          y={baseY - 2}
                          width={barW}
                          height={2}
                          rx={1}
                          className="fill-gray-300 dark:fill-zinc-700 transition-colors"
                        />
                      )}

                      {/* Active/Published Green Base Bar */}
                      {d.active > 0 && (
                        <rect
                          x={barX}
                          y={activeY}
                          width={barW}
                          height={Math.max(3, activeH)}
                          fill="#10b981"
                          rx={d.other === 0 ? 3 : 0}
                          opacity={hoveredBarIndex !== null && !isHovered ? 0.35 : 1}
                          className="transition-all duration-200"
                        />
                      )}

                      {/* Pending/Review Navy Stacked Bar on Top */}
                      {d.other > 0 && (
                        <rect
                          x={barX}
                          y={otherY}
                          width={barW}
                          height={Math.max(3, otherH)}
                          fill="#003E83"
                          rx={3}
                          className="dark:fill-blue-500 transition-all duration-200"
                          opacity={hoveredBarIndex !== null && !isHovered ? 0.35 : 1}
                        />
                      )}

                      {/* Column X-Axis Label */}
                      <text
                        x={colCenter}
                        y={svgHeight - 10}
                        textAnchor="middle"
                        className={`text-[11px] transition-colors ${
                          isHovered
                            ? 'fill-[#003E83] dark:fill-blue-400 font-bold'
                            : 'fill-gray-400 dark:fill-zinc-500 font-medium'
                        }`}
                      >
                        {d.month}
                      </text>
                    </g>
                  );
                })}
              </svg>

              {/* Tooltip Card for Column Bar (Matching ReportsAnalytics lines 947-970) */}
              {hoveredBarIndex !== null && monthlyData[hoveredBarIndex] && (
                <div
                  className="absolute z-20 pointer-events-none bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-700 p-2.5 rounded-md shadow-md text-xs space-y-1.5 min-w-[170px]"
                  style={{
                    left: `${Math.min(72, Math.max(8, (hoveredBarIndex / barCount) * 100))}%`,
                    top: '12px',
                  }}
                >
                  <div className="flex items-center justify-between border-b border-gray-100 dark:border-zinc-800 pb-1">
                    <p className="font-bold text-gray-900 dark:text-zinc-100">
                      {monthlyData[hoveredBarIndex].month}
                    </p>
                    <span className="text-[11px] font-semibold text-gray-500 dark:text-zinc-400">
                      {monthlyData[hoveredBarIndex].recordsIngested} {monthlyData[hoveredBarIndex].recordsIngested === 1 ? 'record' : 'records'}
                    </span>
                  </div>
                  <div className="space-y-1 text-gray-600 dark:text-zinc-300">
                    <div className="flex items-center justify-between gap-3">
                      <span className="flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-xs bg-[#10b981]" />
                        <span>Active:</span>
                      </span>
                      <span className="font-bold text-[#10b981]">
                        {monthlyData[hoveredBarIndex].active}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-xs bg-[#003E83]" />
                        <span>Pending / Other:</span>
                      </span>
                      <span className="font-bold text-[#003E83] dark:text-blue-400">
                        {monthlyData[hoveredBarIndex].other}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Symmetrical 3-Card Metrics Footer (Matching ReportsAnalytics lines 983-1003) */}
          <div className="mt-3 pt-2.5 border-t border-gray-100 dark:border-zinc-800 grid grid-cols-3 gap-2 text-center">
            <div className="p-1.5 sm:p-2 rounded-md bg-gray-50 dark:bg-zinc-800/50 border border-gray-200 dark:border-zinc-800 flex flex-col justify-center">
              <p className="text-xs sm:text-sm font-bold text-gray-900 dark:text-white truncate">{timeframeLabel}</p>
              <p className="text-[10px] sm:text-[11px] text-gray-500 dark:text-zinc-400 truncate">Timeframe</p>
            </div>
            <div className="p-1.5 sm:p-2 rounded-md bg-gray-50 dark:bg-zinc-800/50 border border-gray-200 dark:border-zinc-800 flex flex-col justify-center">
              <p className="text-xs sm:text-sm font-bold text-[#003E83] dark:text-blue-400 truncate">
                {stats.totalRecords.toLocaleString()}
              </p>
              <p className="text-[10px] sm:text-[11px] text-gray-500 dark:text-zinc-400 truncate">Total Ingested</p>
            </div>
            <div className="p-1.5 sm:p-2 rounded-md bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 flex flex-col justify-center">
              <p className="text-xs sm:text-sm font-bold text-emerald-700 dark:text-emerald-400 truncate">
                {peakPeriod.name} ({peakPeriod.count})
              </p>
              <p className="text-[10px] sm:text-[11px] text-emerald-700/80 dark:text-emerald-400/80 truncate">
                Peak Ingestion
              </p>
            </div>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* CHART 2: System Health & Dataset Hub (Identical to Admin ReportsAnalytics)*/}
        {/* ========================================================================= */}
        <div className="bg-white dark:bg-zinc-900 rounded-md shadow-xs border border-gray-200 dark:border-zinc-800 p-4 sm:p-5 flex flex-col justify-between h-full">
          <div>
            {/* Header: Title + Switch Tabs */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3 pb-3 border-b border-gray-100 dark:border-zinc-800">
              <div>
                <h3 className="font-semibold text-sm md:text-base text-gray-900 dark:text-white flex items-center gap-2">
                  <Activity className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>System Health & Dataset Hub</span>
                </h3>
                <p className="text-xs text-gray-500 dark:text-zinc-400 mt-0.5">
                  Entity operational status and cross-dataset distribution
                </p>
              </div>

              {/* Tab Switcher Pills (Dataset Mix vs Health Status) */}
              <div className="flex items-center gap-1 bg-gray-100 dark:bg-zinc-800/80 p-0.5 rounded-md border border-gray-200/50 dark:border-zinc-700/50 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => {
                    setReportsChartTab('dataset');
                    setHoveredSliceIndex(null);
                  }}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-all cursor-pointer ${
                    reportsChartTab === 'dataset'
                      ? 'bg-white dark:bg-zinc-900 text-gray-900 dark:text-white shadow-xs'
                      : 'text-gray-500 dark:text-zinc-400 hover:text-gray-900 dark:hover:text-white'
                  }`}
                >
                  Dataset Mix
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setReportsChartTab('health');
                    setHoveredSliceIndex(null);
                  }}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-all cursor-pointer ${
                    reportsChartTab === 'health'
                      ? 'bg-white dark:bg-zinc-900 text-gray-900 dark:text-white shadow-xs'
                      : 'text-gray-500 dark:text-zinc-400 hover:text-gray-900 dark:hover:text-white'
                  }`}
                >
                  Health Status
                </button>
              </div>
            </div>

            {/* Donut Chart Canvas Container (Exact Recharts 65-100 radius proportions) */}
            <div className="relative h-[250px] w-full flex items-center justify-center my-1 select-none">
              {donutGeometry.total === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-gray-400 dark:text-zinc-500 text-xs">
                  <Activity className="w-8 h-8 mb-2 stroke-1 text-gray-300 dark:text-zinc-600" />
                  <p>No entity records found</p>
                </div>
              ) : (
                <>
                  {/* Center Donut Label */}
                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none z-0">
                    <span className="text-2xl font-bold text-gray-900 dark:text-zinc-100">
                      {reportsChartTab === 'dataset' ? globalTotalRecords.toLocaleString() : `${activePct}%`}
                    </span>
                    <span className="text-[11px] text-gray-500 dark:text-zinc-400 font-medium">
                      {reportsChartTab === 'dataset' ? 'Total Records' : 'Operational'}
                    </span>
                  </div>

                  {/* Clean SVG Vector Donut with uniform 3.5px gaps */}
                  <svg viewBox="0 0 250 250" className="w-[240px] h-[240px] relative z-10 overflow-visible">
                    <g transform="rotate(-90 125 125)">
                      {donutGeometry.slices.map((slice, idx) => {
                        const isHovered = hoveredSliceIndex === idx;
                        return (
                          <circle
                            key={`slice-${idx}`}
                            cx={125}
                            cy={125}
                            r={donutGeometry.radius}
                            fill="none"
                            stroke={slice.color}
                            strokeWidth={isHovered ? 38 : 34}
                            strokeDasharray={slice.strokeDasharray}
                            strokeDashoffset={slice.strokeDashoffset}
                            className="cursor-pointer transition-all duration-200"
                            opacity={hoveredSliceIndex !== null && !isHovered ? 0.45 : 1}
                            onMouseEnter={() => setHoveredSliceIndex(idx)}
                            onMouseLeave={() => setHoveredSliceIndex(null)}
                          />
                        );
                      })}
                    </g>
                  </svg>

                  {/* Floating Tooltip for Donut Slice (Matching ReportsAnalytics lines 1106-1127) */}
                  {hoveredSliceIndex !== null && donutGeometry.slices[hoveredSliceIndex] && (
                    <div className="absolute top-2 right-2 z-20 pointer-events-none bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-700 p-2.5 rounded-md shadow-md text-xs space-y-1">
                      <p className="font-semibold text-gray-900 dark:text-zinc-100 flex items-center gap-1.5">
                        <span
                          className="w-2.5 h-2.5 rounded-full"
                          style={{ backgroundColor: donutGeometry.slices[hoveredSliceIndex].color }}
                        />
                        {donutGeometry.slices[hoveredSliceIndex].name}
                      </p>
                      <div className="flex items-center gap-3 pt-1 border-t border-gray-100 dark:border-zinc-800">
                        <span className="text-gray-900 dark:text-zinc-100 font-bold">
                          {donutGeometry.slices[hoveredSliceIndex].count.toLocaleString()}{' '}
                          {donutGeometry.slices[hoveredSliceIndex].count === 1 ? 'record' : 'records'}
                        </span>
                        <span className="text-[#003E83] dark:text-blue-400 font-semibold">
                          ({donutGeometry.slices[hoveredSliceIndex].percentage}%)
                        </span>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Legend / Breakdown Grid (CategoryDistribution design matching ReportsAnalytics lines 1137-1187) */}
            <div className="grid grid-cols-2 gap-x-3 gap-y-2 pt-2 border-t border-gray-100 dark:border-zinc-800">
              {reportsChartTab === 'dataset' ? (
                <>
                  {activeComposition.map((item) => (
                    <div key={item.name} className="flex items-center justify-between text-xs min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0 pr-1">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: item.fillColor }}
                        />
                        <span className="text-gray-700 dark:text-zinc-300 font-medium truncate text-[11px]">
                          {item.name}
                        </span>
                      </div>
                      <span className="text-gray-500 dark:text-zinc-400 text-[10px] font-semibold shrink-0">
                        {item.percentage}% <span className="font-normal text-gray-400">({item.count})</span>
                      </span>
                    </div>
                  ))}
                  {activeComposition.length === 0 && (
                    <p className="text-xs text-gray-400 col-span-2 text-center py-2">
                      No composition records found
                    </p>
                  )}
                </>
              ) : (
                <>
                  {activeStatusItems.map((item) => (
                    <div key={item.name} className="flex items-center justify-between text-xs min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0 pr-1">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="text-gray-700 dark:text-zinc-300 font-medium truncate text-[11px]">
                          {item.name}
                        </span>
                      </div>
                      <span className="text-gray-500 dark:text-zinc-400 text-[10px] font-semibold shrink-0">
                        {item.percentage}% <span className="font-normal text-gray-400">({item.count})</span>
                      </span>
                    </div>
                  ))}
                  <div className="flex items-center justify-between text-xs min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0 pr-1">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0 bg-[#a855f7]" />
                      <span className="text-gray-700 dark:text-zinc-300 font-medium truncate text-[11px]">
                        Total Entities
                      </span>
                    </div>
                    <span className="text-[#a855f7] dark:text-purple-400 text-[10px] font-semibold shrink-0">
                      {globalTotalRecords.toLocaleString()}
                    </span>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
