import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  ArrowLeft,
  FileText,
  Activity,
  Calendar,
  Layers,
  CheckCircle2,
  Clock,
  Star,
  Filter,
  RotateCcw,
  ChevronDown,
  TrendingUp,
  TrendingDown,
  DollarSign,
  ArrowUpRight,
  CreditCard,
  XCircle,
  Info,
  AlertTriangle
} from 'lucide-react';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
  PieChart,
  Pie
} from 'recharts';
import { Link } from 'react-router-dom';
import reportService from '../../services/reportService';
import { useLanguage } from '../../i18n';
import useRealtimeSync from '../../hooks/useRealtimeSync';
import DateRangeFilter from './DateRangeFilter';
import { getRangeLabel, isRangeComplete, formatDateSpan } from './reportRange';
import ReportInsights from './insights/ReportInsights';

const DEFAULT_RANGE = { preset: 'this_year', from: '', to: '' };

const DATASET_OPTIONS = [
  { value: 'payments', key: 'reports.datasetPayments', fallback: 'Payments & Revenue' },
  { value: 'payouts', key: 'reports.datasetPayouts', fallback: 'Payout Settlements' },
  { value: 'bookings', key: 'reports.datasetBookings', fallback: 'Bookings & Reservations' },
  { value: 'places', key: 'reports.datasetPlaces', fallback: 'Places & Attractions' },
  { value: 'events', key: 'reports.datasetEvents', fallback: 'Events & Festivals' },
  { value: 'tours', key: 'reports.datasetTours', fallback: 'Tours' },
  { value: 'users', key: 'reports.datasetUsers', fallback: 'Users & Accounts' },
  { value: 'reviews', key: 'reports.datasetReviews', fallback: 'Ratings & Reviews' },
  { value: 'categories', key: 'reports.datasetCategories', fallback: 'Categories' }
];

// KPI that counts new records of a dataset, used for its "change vs previous period".
const NEW_RECORD_KPI = { places: 'new_places', events: 'new_events', tours: 'new_tours', users: 'new_users', reviews: 'reviews' };

const TONES = {
  info: { color: 'text-[var(--color-info-text)] dark:text-[var(--color-info-dark-text)]', bg: 'bg-[var(--color-info-bg)] dark:bg-[var(--color-info-dark-bg)]' },
  success: { color: 'text-[var(--color-success-text)] dark:text-[var(--color-success-dark-text)]', bg: 'bg-[var(--color-success-bg)] dark:bg-[var(--color-success-dark-bg)]' },
  warning: { color: 'text-[var(--color-warning-text)] dark:text-[var(--color-warning-dark-text)]', bg: 'bg-[var(--color-warning-bg)] dark:bg-[var(--color-warning-dark-bg)]' },
  danger: { color: 'text-[var(--color-danger-text)] dark:text-[var(--color-danger-dark-text)]', bg: 'bg-[var(--color-danger-bg)] dark:bg-[var(--color-danger-dark-bg)]' },
  purple: { color: 'text-[var(--color-purple-badge-text)] dark:text-[var(--color-purple-badge-dark-text)]', bg: 'bg-[var(--color-purple-badge-bg)] dark:bg-[var(--color-purple-badge-dark-bg)]' }
};

const money = (v) => `$${Number(v || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const num = (v) => Number(v || 0).toLocaleString();
const pctText = (v) => `${Number(v).toLocaleString(undefined, { maximumFractionDigits: 1 })}%`;
const orDash = (v, format) => (v === null || v === undefined ? '—' : format(v));

const selectClass = 'appearance-none w-full sm:w-auto pl-3.5 pr-8 py-2 border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] rounded-md bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] text-xs md:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[var(--color-input)] focus:border-transparent cursor-pointer shadow-xs';

function FilterSelect({ value, onChange, label, children }) {
  return (
    <div className="relative w-full sm:w-auto">
      <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label} title={label} className={selectClass}>
        {children}
      </select>
      <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--color-text-muted-light)] dark:text-[var(--color-text-secondary-dark)] pointer-events-none" />
    </div>
  );
}

/** "+12% / −3 pts" against the previous period; green when the move is good. */
function ChangeBadge({ value, isRate, invert, previousLabel, t }) {
  const muted = 'text-[11px] text-[var(--color-text-muted-light)] dark:text-[var(--color-text-secondary-dark)]';
  if (value === null || value === undefined) {
    return <span className={muted} title={previousLabel}>{t('reports.changeNotAvailable', 'No earlier data to compare')}</span>;
  }
  if (value === 0) {
    return <span className={muted} title={previousLabel}>{t('reports.changeNone', 'No change vs previous period')}</span>;
  }
  const up = value > 0;
  const good = invert ? !up : up;
  const Icon = up ? TrendingUp : TrendingDown;
  const signed = `${up ? '+' : '−'}${Math.abs(value).toLocaleString(undefined, { maximumFractionDigits: 1 })}`;
  return (
    <span className="inline-flex items-center gap-1 text-[11px]" title={previousLabel}>
      <span className={`inline-flex items-center gap-0.5 font-semibold ${good ? 'text-[var(--color-success-text)] dark:text-[var(--color-success-dark-text)]' : 'text-[var(--color-danger-text)] dark:text-[var(--color-danger-dark-text)]'}`}>
        <Icon className="w-3 h-3" />
        {isRate ? t('reports.changePoints', { value: signed }, `${signed} pts`) : `${signed}%`}
      </span>
      <span className="text-[var(--color-text-muted-light)] dark:text-[var(--color-text-secondary-dark)]">
        {t('reports.vsPreviousPeriod', 'vs previous period')}
      </span>
    </span>
  );
}

export default function ReportsAnalytics() {
  const { t } = useLanguage();
  const [range, setRange] = useState(DEFAULT_RANGE);
  const [selectedDataset, setSelectedDataset] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [provinceId, setProvinceId] = useState('');
  const [businessId, setBusinessId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [bookingType, setBookingType] = useState('');
  const [filterOptions, setFilterOptions] = useState({ provinces: [], businesses: [], categories: [], booking_types: [] });

  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [apiAnalytics, setApiAnalytics] = useState(null);
  const [reportsChartTab, setReportsChartTab] = useState('dataset');
  const latestRequest = useRef(0);

  const rangeReady = isRangeComplete(range);
  const timeframeLabel = useMemo(() => getRangeLabel(range, t), [range, t]);

  useEffect(() => {
    reportService.getFilterOptions()
      .then((res) => {
        if (res?.success && res?.data) {
          setFilterOptions((prev) => ({ ...prev, ...res.data }));
        }
      })
      .catch((e) => console.warn('Could not load report filter options:', e));
  }, []);

  // Range and location / business / category / booking-type filters, shared with the detailed reports.
  const scopeParams = useMemo(() => {
    const params = { range: range.preset };
    if (range.preset === 'custom') {
      params.from = range.from;
      params.to = range.to;
    }
    if (provinceId) params.province_id = provinceId;
    if (businessId) params.business_id = businessId;
    if (categoryId) params.category_id = categoryId;
    if (bookingType) params.booking_type = bookingType;
    return params;
  }, [range, provinceId, businessId, categoryId, bookingType]);

  const fetchServerAnalytics = useCallback(() => {
    if (!rangeReady) return;
    const params = { ...scopeParams, dataset: selectedDataset === 'ALL' ? 'all' : selectedDataset };
    if (statusFilter !== 'ALL') params.status = statusFilter;

    // Only the newest request may update the page, so quick filter changes cannot show stale numbers.
    const requestId = ++latestRequest.current;
    reportService.getAnalytics(params)
      .then((res) => {
        if (requestId !== latestRequest.current) return;
        if (res?.success && res?.data) {
          setApiAnalytics(res.data);
          setLoadError('');
        }
      })
      .catch((e) => {
        if (requestId !== latestRequest.current) return;
        console.warn('Could not fetch server reports analytics:', e);
        setLoadError(t('reports.analyticsLoadError', 'Could not load report analytics. Please try again.'));
      })
      .finally(() => {
        if (requestId === latestRequest.current) setIsLoading(false);
      });
  }, [scopeParams, rangeReady, selectedDataset, statusFilter, t]);

  useEffect(() => {
    fetchServerAnalytics();
  }, [fetchServerAnalytics]);

  useRealtimeSync(
    fetchServerAnalytics,
    25000,
    ['booking_updated', 'payment_updated', 'payout_updated', 'place_updated', 'event_updated', 'tour_updated', 'user_updated', 'review_updated', 'category_updated']
  );

  const kpis = apiAnalytics?.kpis?.current || null;
  const change = apiAnalytics?.kpis?.change || null;
  const previousRange = apiAnalytics?.range?.previous || null;
  const previousLabel = previousRange ? t('reports.comparedWith', { period: formatDateSpan(previousRange.from, previousRange.to) }, `Compared with ${formatDateSpan(previousRange.from, previousRange.to)}`) : '';
  const granularity = apiAnalytics?.range?.granularity || 'month';
  const excludedDatasets = apiAnalytics?.filters?.excluded_datasets || [];
  const datasetExcluded = selectedDataset !== 'ALL' && excludedDatasets.includes(selectedDataset);

  const datasetName = useCallback((key) => {
    const option = DATASET_OPTIONS.find((o) => o.value === key);
    return option ? t(option.key, option.fallback) : key;
  }, [t]);

  // Records created in each period, split by status (server-side, follows every filter).
  const monthlyData = useMemo(() => (apiAnalytics?.record_trends || []).map((item) => {
    const active = Number(item.active ?? 0);
    const other = Number(item.pending ?? 0) + Number(item.other ?? 0);
    return { month: item.label, label: item.label, recordsIngested: active + other, active, other };
  }), [apiAnalytics]);

  const totalRecords = useMemo(
    () => Object.values(apiAnalytics?.record_totals || {}).reduce((sum, n) => sum + Number(n || 0), 0),
    [apiAnalytics]
  );

  const peakMonth = useMemo(() => {
    return monthlyData.reduce((max, curr) => curr.recordsIngested > max.count ? { name: curr.month, count: curr.recordsIngested } : max, { name: monthlyData[0]?.month || '—', count: 0 });
  }, [monthlyData]);

  const trafficData = useMemo(() => (apiAnalytics?.traffic_trends || []).map((item) => ({
    label: item.label,
    sessionTraffic: Number(item.sessionTraffic ?? 0),
    activityTraffic: Number(item.activityTraffic ?? 0),
    totalTraffic: Number(item.totalTraffic ?? (Number(item.sessionTraffic ?? 0) + Number(item.activityTraffic ?? 0)))
  })), [apiAnalytics]);

  const totalTrafficCount = Number(apiAnalytics?.traffic_summary?.total_traffic || 0);

  // Breakdown of the selected dataset (or of all datasets) for the range.
  const compositionData = useMemo(() => {
    const key = selectedDataset === 'ALL' ? 'all' : selectedDataset;
    return (apiAnalytics?.distribution?.[key] || []).map((row) => ({
      name: row.key ? datasetName(row.key) : row.name,
      count: Number(row.count) || 0,
      percentage: Number(row.percentage) || 0,
      fillColor: row.color || '#003E83'
    }));
  }, [apiAnalytics, selectedDataset, datasetName]);

  const statusCounts = useMemo(() => {
    const byKey = {};
    (apiAnalytics?.status_breakdown || []).forEach((s) => { byKey[s.key] = s; });
    return byKey;
  }, [apiAnalytics]);
  const activeCount = Number(statusCounts.active?.count || 0);
  const pendingCount = Number(statusCounts.pending?.count || 0);
  const otherCount = Number(statusCounts.other?.count || 0);
  const activePct = Math.round(Number(statusCounts.active?.percentage || 0));

  const statusBreakdownData = useMemo(() => {
    const labels = {
      active: t('reports.statusGroupActive', 'Active / Settled'),
      pending: t('reports.statusGroupPending', 'Pending'),
      other: t('reports.statusGroupOther', 'Other (cancelled, inactive, completed)')
    };
    return (apiAnalytics?.status_breakdown || [])
      .map((s) => ({ name: labels[s.key] || s.label, count: Number(s.count) || 0, percentage: Math.round(Number(s.percentage) || 0), color: s.color }))
      .filter((s) => s.count > 0 || totalRecords === 0);
  }, [apiAnalytics, totalRecords, t]);

  const filtersActive = Boolean(provinceId || businessId || categoryId || bookingType);
  const isFilterActive = range.preset !== DEFAULT_RANGE.preset || selectedDataset !== 'ALL' || statusFilter !== 'ALL' || filtersActive;

  const handleReset = () => {
    setRange(DEFAULT_RANGE);
    setSelectedDataset('ALL');
    setStatusFilter('ALL');
    setProvinceId('');
    setBusinessId('');
    setCategoryId('');
    setBookingType('');
  };

  const stats = useMemo(() => {
    if (!kpis) return [];
    const card = (label, value, subtext, icon, tone, changeKey = null, invert = false) => ({
      label,
      value,
      subtext,
      icon,
      tone,
      hasChange: Boolean(change) && changeKey !== null,
      change: change && changeKey ? change[changeKey] : null,
      isRate: Boolean(changeKey && changeKey.endsWith('_rate')),
      invert
    });

    const bookingsCard = card(
      t('reports.kpiBookings', 'Bookings'),
      orDash(kpis.bookings, num),
      t('reports.subtextBookings', { completed: kpis.bookings_completed ?? 0, cancelled: kpis.bookings_cancelled ?? 0 }),
      FileText, 'info', 'bookings'
    );
    const revenueCard = card(
      t('reports.kpiPaidRevenue', 'Paid Revenue'),
      orDash(kpis.revenue, money),
      t('reports.subtextPaidRevenue', { paid: kpis.payments_paid ?? 0, total: kpis.payments ?? 0, rate: kpis.payment_success_rate ?? 0 }),
      DollarSign, 'success', 'revenue'
    );
    const commissionCard = card(
      t('reports.kpiCommission', 'Platform Commission'),
      orDash(kpis.commission, money),
      t('reports.subtextCommission', 'From recorded commission transactions'),
      TrendingUp, 'warning', 'commission'
    );
    const disbursedCard = card(
      t('reports.statDisbursedPayouts', 'Disbursed to Businesses'),
      orDash(kpis.payouts_disbursed, money),
      t('reports.subtextPayoutsCount', { count: kpis.payouts ?? 0 }),
      ArrowUpRight, 'purple', 'payouts_disbursed'
    );

    if (selectedDataset === 'payments') {
      return [
        revenueCard,
        card(t('reports.kpiPayments', 'Payments'), orDash(kpis.payments, num),
          t('reports.subtextPaymentsSplit', { paid: kpis.payments_paid ?? 0, pending: kpis.payments_pending ?? 0, failed: kpis.payments_failed ?? 0 }),
          CreditCard, 'info', 'payments'),
        card(t('reports.kpiPaymentSuccess', 'Payment Success Rate'), orDash(kpis.payment_success_rate, pctText),
          t('reports.subtextPaymentSuccess', 'Paid out of all payments created in this period'),
          CheckCircle2, 'success', 'payment_success_rate'),
        commissionCard
      ];
    }

    if (selectedDataset === 'payouts') {
      return [
        disbursedCard,
        card(t('reports.kpiPendingPayouts', 'Pending Payout Requests'), orDash(kpis.payouts_pending_amount, money),
          t('reports.subtextPendingPayouts', 'Requested in this period, awaiting approval'),
          Clock, 'warning', 'payouts_pending_amount', true),
        card(t('reports.kpiPayoutRequests', 'Payout Requests'), orDash(kpis.payouts, num),
          t('reports.subtextPayoutRequests', 'Created in this period'),
          FileText, 'info', 'payouts'),
        card(t('reports.kpiRefunded', 'Refunded to Customers'), orDash(kpis.refunded_amount, money),
          t('reports.subtextRefunds', { count: kpis.refunds ?? 0 }),
          XCircle, 'danger', 'refunded_amount', true)
      ];
    }

    if (selectedDataset === 'bookings') {
      return [
        bookingsCard,
        card(t('reports.kpiBookedValue', 'Booked Value'), orDash(kpis.booked_value, money),
          t('reports.subtextAvgBooking', { value: orDash(kpis.avg_booking_value, money) }),
          DollarSign, 'success', 'booked_value'),
        card(t('reports.kpiCompletionRate', 'Completion Rate'), orDash(kpis.completion_rate, pctText),
          t('reports.subtextCompletedCount', { count: kpis.bookings_completed ?? 0 }),
          CheckCircle2, 'info', 'completion_rate'),
        card(t('reports.kpiCancellationRate', 'Cancellation Rate'), orDash(kpis.cancellation_rate, pctText),
          t('reports.subtextCancelledCount', { count: kpis.bookings_cancelled ?? 0 }),
          XCircle, 'danger', 'cancellation_rate', true)
      ];
    }

    if (selectedDataset !== 'ALL') {
      // Record datasets: counts follow the status filter, so the change is shown only without one.
      const newKey = statusFilter === 'ALL' ? (NEW_RECORD_KPI[selectedDataset] || null) : null;
      const fourth = selectedDataset === 'reviews'
        ? card(t('reports.kpiAverageRating', 'Average Rating'), orDash(kpis.avg_rating, (v) => `${v} ★`),
          t('reports.subtextAverageRating', 'From reviews written in this period'),
          Star, 'warning', 'avg_rating')
        : card(t('reports.kpiOtherCount', 'Other Status'), num(otherCount),
          t('reports.subtextOtherCount', 'Cancelled, inactive or completed'),
          Layers, 'purple');
      return [
        card(t('reports.kpiNewRecords', 'New in Period'), num(totalRecords),
          t('reports.subtextNewRecords', { dataset: datasetName(selectedDataset) }),
          FileText, 'info', newKey),
        card(t('reports.kpiActiveShare', 'Active Share'), pctText(activePct),
          t('reports.subtextActiveCount', { count: activeCount }),
          CheckCircle2, 'success'),
        card(t('reports.kpiPendingCount', 'Pending'), num(pendingCount),
          t('reports.subtextPendingCount', 'Waiting for review or approval'),
          Clock, 'warning'),
        fourth
      ];
    }

    return [bookingsCard, revenueCard, commissionCard, disbursedCard];
  }, [kpis, change, selectedDataset, statusFilter, totalRecords, activePct, activeCount, pendingCount, otherCount, datasetName, t]);

  const velocitySubtitle = {
    hour: t('reports.chartVelocityHourly', 'Hourly distribution of active/published vs pending records'),
    day: t('reports.chartVelocityDaily', 'Daily distribution of active/published vs pending records'),
    week: t('reports.chartVelocityWeekly', 'Weekly distribution of active/published vs pending records'),
    month: t('reports.chartVelocityMonthly', 'Monthly distribution of active/published vs pending records'),
    year: t('reports.chartVelocityYearly', 'Yearly distribution of active vs pending records')
  }[granularity];

  const trafficSubtitle = {
    hour: t('reports.chartTrafficHourly', 'Hourly login sessions vs platform engagement traffic'),
    day: t('reports.chartTrafficDaily', 'Daily login sessions vs platform engagement traffic'),
    week: t('reports.chartTrafficWeekly', 'Weekly login sessions vs platform engagement traffic'),
    month: t('reports.chartTrafficMonthly', 'Monthly login sessions vs platform engagement traffic'),
    year: t('reports.chartTrafficYearly', 'Yearly login sessions vs platform engagement traffic')
  }[granularity];

  return (
    <div className="flex flex-col">
      {/* 1. Standard Page Header */}
      <div className="mb-6 sm:mb-8">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] tracking-tight">
              {t('reports.analyticsTitle', 'Reports Analytics')}
            </h1>
            <p className="text-xs sm:text-sm text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mt-1">
              {t('reports.analyticsSubtitle', 'Cross-dataset intelligence, volume trends, and database metrics')}
            </p>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 flex-wrap">
            <Link
              to="/reports"
              className="flex items-center justify-center gap-1.5 md:gap-2 px-4 py-2 text-xs md:text-sm font-medium rounded-md border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] hover:bg-gray-100 dark:hover:bg-gray-800 text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] shadow-xs transition-colors cursor-pointer shrink-0 w-full sm:w-auto"
            >
              <ArrowLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span>{t('reports.btnBackToReports', 'Back to Reports')}</span>
            </Link>
          </div>
        </div>
      </div>

      {/* 2. Analytics Filters Toolbar */}
      <div className="bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] rounded-md shadow-xs border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] px-4 md:px-6 py-3.5 mb-6 sm:mb-8 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <Filter className="w-4 h-4 text-[#003E83] dark:text-blue-400 shrink-0" />
            <span className="text-sm font-bold text-[var(--color-text-primary-light)] dark:text-[var(--color-white)]">
              {t('reports.filterAnalytics', 'Filter Analytics')}
            </span>
            <span className="text-xs text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)]">
              {t('reports.recordsCount', { count: totalRecords.toLocaleString() }, `(${totalRecords.toLocaleString()} records)`)}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <DateRangeFilter value={range} onChange={setRange} />
            {isFilterActive && (
              <button
                type="button"
                onClick={handleReset}
                className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-rose-600 hover:text-rose-700 dark:text-rose-400 dark:hover:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-md cursor-pointer transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{t('reports.btnReset', 'Reset')}</span>
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <FilterSelect value={selectedDataset} onChange={setSelectedDataset} label={t('reports.filterDataset', 'Dataset')}>
            <option value="ALL">{t('reports.datasetAll', 'All Datasets (Global)')}</option>
            {DATASET_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{t(o.key, o.fallback)}</option>
            ))}
          </FilterSelect>

          <FilterSelect value={statusFilter} onChange={setStatusFilter} label={t('reports.statusScopeHint', 'Status narrows the record charts. Money figures keep their own status rules.')}>
            <option value="ALL">{t('reports.statusAllOptions', 'All Statuses')}</option>
            <option value="active">{t('reports.statusGroupActive', 'Active / Settled')}</option>
            <option value="pending">{t('reports.statusGroupPending', 'Pending')}</option>
            <option value="other">{t('reports.statusGroupOther', 'Other (cancelled, inactive, completed)')}</option>
          </FilterSelect>

          <FilterSelect value={provinceId} onChange={setProvinceId} label={t('reports.filterProvince', 'Province')}>
            <option value="">{t('reports.allProvinces', 'All Provinces')}</option>
            {filterOptions.provinces.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </FilterSelect>

          <FilterSelect value={businessId} onChange={setBusinessId} label={t('reports.filterBusiness', 'Business')}>
            <option value="">{t('reports.allBusinesses', 'All Businesses')}</option>
            {filterOptions.businesses.map((b) => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </FilterSelect>

          <FilterSelect value={categoryId} onChange={setCategoryId} label={t('reports.filterCategory', 'Category')}>
            <option value="">{t('reports.allCategories', 'All Categories')}</option>
            {filterOptions.categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </FilterSelect>

          <FilterSelect value={bookingType} onChange={setBookingType} label={t('reports.filterBookingType', 'Booking type')}>
            <option value="">{t('reports.allBookingTypes', 'All Booking Types')}</option>
            {filterOptions.booking_types.map((type) => (
              <option key={type} value={type}>{type.charAt(0).toUpperCase() + type.slice(1).replace(/_/g, ' ')}</option>
            ))}
          </FilterSelect>
        </div>

        {/* Notes about what the numbers cover */}
        <div className="flex flex-col gap-1.5 text-[11px] text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)]">
          {!rangeReady && (
            <p className="flex items-center gap-1.5 text-[var(--color-warning-text)] dark:text-[var(--color-warning-dark-text)]">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              {t('reports.customRangeIncomplete', 'Pick a start and end date (start before end) to update the report.')}
            </p>
          )}
          {loadError && (
            <p className="flex items-center gap-1.5 text-[var(--color-danger-text)] dark:text-[var(--color-danger-dark-text)]">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              {loadError}
            </p>
          )}
          {apiAnalytics?.range && (
            <p className="flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 shrink-0" />
              {t('reports.showingPeriod', { period: formatDateSpan(apiAnalytics.range.from, apiAnalytics.range.to) }, `Showing ${formatDateSpan(apiAnalytics.range.from, apiAnalytics.range.to)}`)}
              {previousLabel && <span>· {previousLabel}</span>}
            </p>
          )}
          {filtersActive && excludedDatasets.length > 0 && (
            <p className="flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5 shrink-0" />
              {datasetExcluded
                ? t('reports.datasetNotFilterable', { dataset: datasetName(selectedDataset) }, `${datasetName(selectedDataset)} cannot be narrowed by the chosen filters, so nothing is shown.`)
                : t('reports.excludedDatasets', { list: excludedDatasets.map(datasetName).join(', ') }, `Not included with these filters: ${excludedDatasets.map(datasetName).join(', ')}`)}
            </p>
          )}
          {statusFilter !== 'ALL' && (
            <p className="flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5 shrink-0" />
              {t('reports.statusScopeHint', 'Status narrows the record charts. Money figures keep their own status rules.')}
            </p>
          )}
        </div>
      </div>

      {/* 3. Top 4 KPI Metrics Cards */}
      <div className={`grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6 sm:mb-8 transition-opacity ${isLoading ? 'opacity-60' : ''}`}>
        {stats.length === 0 && [0, 1, 2, 3].map((i) => (
          <div key={i} className="h-[112px] rounded-md bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] animate-pulse" />
        ))}
        {stats.map((stat) => {
          const IconComponent = stat.icon;
          const tone = TONES[stat.tone] || TONES.info;
          return (
            <div
              key={stat.label}
              className="bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] rounded-md p-4 shadow-xs border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] flex flex-col justify-between"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] font-medium truncate">
                    {stat.label}
                  </p>
                  <p className="text-lg md:text-xl font-bold text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] mt-1 tracking-tight">
                    {stat.value}
                  </p>
                </div>
                <div className={`p-2 rounded-md shrink-0 ${tone.bg}`}>
                  <IconComponent className={`w-4 h-4 md:w-5 md:h-5 ${tone.color}`} />
                </div>
              </div>
              {stat.hasChange && (
                <div className="mt-1.5">
                  <ChangeBadge value={stat.change} isRate={stat.isRate} invert={stat.invert} previousLabel={previousLabel} t={t} />
                </div>
              )}
              <p className="text-[11px] text-[var(--color-text-muted-light)] dark:text-[var(--color-text-secondary-dark)] mt-1.5">
                {stat.subtext}
              </p>
            </div>
          );
        })}
      </div>

      {/* 4. Balanced Side-by-Side Analytics Charts Grid */}
      <div className={`grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6 sm:mb-8 transition-opacity ${isLoading ? 'opacity-60' : ''}`}>
        
        {/* Chart 1: Record Ingestion Velocity */}
        <div className="bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] rounded-md shadow-xs border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] p-4 sm:p-5 flex flex-col justify-between">
          <div>
            {/* Header: Title + Volume Badge */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3 pb-3 border-b border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)]">
              <div>
                <h3 className="font-semibold text-sm md:text-base text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-[#003E83] dark:text-blue-400" />
                  <span>{t('reports.chartVelocityTitle', { timeframe: timeframeLabel }, `Record Ingestion Velocity (${timeframeLabel})`)}</span>
                </h3>
                <p className="text-xs text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mt-0.5">
                  {velocitySubtitle}
                </p>
              </div>
              <span className="text-[11px] font-semibold px-2.5 py-1 rounded-md border border-blue-100 dark:border-blue-900/50 bg-blue-50 dark:bg-blue-950/40 text-[#003E83] dark:text-blue-400 shrink-0 self-start sm:self-center">
                {t('reports.totalVelocityRecords', { count: totalRecords.toLocaleString() }, `Total: ${totalRecords.toLocaleString()} Records`)}
              </span>
            </div>

            {/* Clean Non-Wrapped Legend Under Title */}
            <div className="flex items-center gap-3 sm:gap-4 flex-wrap mb-3 text-xs text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)]">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#10b981]" />
                <span>{t('reports.legendActivePublished', 'Active / Published')}</span>
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#003E83]" />
                <span>{t('reports.legendPendingReview', 'Pending & Other')}</span>
              </span>
            </div>

            <div className="h-[250px] w-full relative">
              {monthlyData.every((m) => m.recordsIngested === 0) && (
                <div className="absolute inset-0 z-10 flex flex-col items-center justify-center text-gray-400 text-xs pointer-events-none">
                  <Activity className="w-8 h-8 mb-2 stroke-1 text-gray-300 dark:text-zinc-600" />
                  <p>{t('reports.noDataForPeriod', 'No data for this period')}</p>
                </div>
              )}
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlyData} margin={{ top: 10, right: 10, left: -15, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
                  <XAxis 
                    dataKey="month" 
                    stroke="#9CA3AF" 
                    fontSize={11} 
                    tick={{ fontSize: 11, fill: '#9CA3AF' }}
                    tickLine={false}
                    axisLine={{ stroke: '#E5E7EB' }}
                  />
                  <YAxis 
                    stroke="#9CA3AF" 
                    fontSize={11} 
                    tick={{ fontSize: 11, fill: '#9CA3AF' }}
                    tickLine={false}
                    axisLine={{ stroke: '#E5E7EB' }}
                    domain={[0, (dataMax) => (Number.isFinite(dataMax) && dataMax > 5 ? Math.ceil(dataMax * 1.1) : 5)]}
                    allowDecimals={false} 
                    width={32}
                  />
                  <Tooltip
                    content={({ active, payload, label }) => {
                      if (active && payload && payload.length) {
                        const mData = payload[0]?.payload;
                        const actCount = mData?.active || 0;
                        const othCount = mData?.other || 0;
                        const totM = actCount + othCount;
                        return (
                          <div className="bg-[var(--color-white)] dark:bg-zinc-900 border border-gray-200 dark:border-zinc-700 p-2.5 rounded-md shadow-md text-xs space-y-1.5 min-w-[170px]">
                            <div className="flex items-center justify-between border-b border-gray-100 dark:border-zinc-800 pb-1">
                              <p className="font-bold text-gray-900 dark:text-zinc-100">{label}</p>
                              <span className="text-[11px] font-semibold text-gray-500 dark:text-zinc-400">
                                {totM} {totM === 1 ? t('reports.tooltipSingleRecord', 'record') : t('reports.tooltipPluralRecords', 'records')}
                              </span>
                            </div>
                            <div className="space-y-1 text-gray-600 dark:text-zinc-300">
                              <div className="flex items-center justify-between gap-3">
                                <span className="flex items-center gap-1.5">
                                  <span className="w-2 h-2 rounded-xs bg-[#10b981]" />
                                  {t('reports.tooltipActive', 'Active:')}
                                </span>
                                <span className="font-bold text-[#10b981]">{actCount}</span>
                              </div>
                              <div className="flex items-center justify-between gap-3">
                                <span className="flex items-center gap-1.5">
                                  <span className="w-2 h-2 rounded-xs bg-[#003E83]" />
                                  {t('reports.tooltipPendingOther', 'Pending / Other:')}
                                </span>
                                <span className="font-bold text-[#003E83] dark:text-blue-400">{othCount}</span>
                              </div>
                            </div>
                          </div>
                        );
                      }
                      return null;
                    }}
                  />
                  <Bar dataKey="active" stackId="recs" fill="#10b981" radius={[0, 0, 0, 0]} name={t('reports.legendActivePublished', 'Active / Published')} barSize={16} isAnimationActive={true} animationDuration={800} />
                  <Bar dataKey="other" stackId="recs" fill="#003E83" radius={[3, 3, 0, 0]} name={t('reports.legendPendingReview', 'Pending & Other')} barSize={16} isAnimationActive={true} animationDuration={800} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Symmetrical 3-Card Metrics Footer */}
          <div className="mt-3 pt-2.5 border-t border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] grid grid-cols-3 gap-2 text-center">
            <div className="p-1.5 sm:p-2 rounded-md bg-[var(--color-surface-hover-light)] dark:bg-[var(--color-surface-hover-dark)]/50 border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)]">
              <p className="text-xs sm:text-sm font-bold text-[var(--color-text-primary-light)] dark:text-[var(--color-white)]">{timeframeLabel}</p>
              <p className="text-[10px] sm:text-[11px] text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] truncate">
                {t('reports.footerTimeframe', 'Timeframe')}
              </p>
            </div>
            <div className="p-1.5 sm:p-2 rounded-md bg-[var(--color-surface-hover-light)] dark:bg-[var(--color-surface-hover-dark)]/50 border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)]">
              <p className="text-xs sm:text-sm font-bold text-[#003E83] dark:text-blue-400">{totalRecords.toLocaleString()}</p>
              <p className="text-[10px] sm:text-[11px] text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] truncate">
                {t('reports.footerTotalIngested', 'Total Ingested')}
              </p>
            </div>
            <div className="p-1.5 sm:p-2 rounded-md bg-[var(--color-success-bg)] dark:bg-[var(--color-success-dark-bg)] border border-[var(--color-success-border)] dark:border-[var(--color-success-dark-border)]">
              <p className="text-xs sm:text-sm font-bold text-[var(--color-success-text)] dark:text-[var(--color-success-dark-text)]">{peakMonth.name} ({peakMonth.count})</p>
              <p className="text-[10px] sm:text-[11px] text-[var(--color-success-text)] dark:text-[var(--color-success-dark-text)] truncate">
                {t('reports.footerPeakIngestion', 'Peak Ingestion')}
              </p>
            </div>
          </div>
        </div>

        {/* Chart 2: System Health & Dataset Distribution Hub */}
        <div className="bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] rounded-md shadow-sm border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] p-5 flex flex-col justify-between h-full">
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3 pb-3 border-b border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)]">
              <div>
                <h3 className="font-semibold text-sm md:text-base text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] flex items-center gap-2">
                  <Activity className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>{t('reports.chartHealthHubTitle', 'System Health & Dataset Hub')}</span>
                </h3>
                <p className="text-xs text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)]">
                  {t('reports.chartHealthHubSubtitle', 'Entity operational status and cross-dataset distribution')}
                </p>
              </div>
              <div className="flex items-center gap-1 bg-gray-100 dark:bg-zinc-800/80 p-0.5 rounded-md border border-gray-200/50 dark:border-zinc-700/50 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => setReportsChartTab('dataset')}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-sm transition-all cursor-pointer ${
                    reportsChartTab === 'dataset'
                      ? 'bg-[var(--color-white)] dark:bg-zinc-900 text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] shadow-xs'
                      : 'text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] hover:text-gray-900 dark:hover:text-white'
                  }`}
                >
                  {t('reports.tabDatasetMix', 'Dataset Mix')}
                </button>
                <button
                  type="button"
                  onClick={() => setReportsChartTab('health')}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-sm transition-all cursor-pointer ${
                    reportsChartTab === 'health'
                      ? 'bg-[var(--color-white)] dark:bg-zinc-900 text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] shadow-xs'
                      : 'text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] hover:text-gray-900 dark:hover:text-white'
                  }`}
                >
                  {t('reports.tabHealthStatus', 'Health Status')}
                </button>
              </div>
            </div>

            {/* Donut Chart Container (Modeled identically to CategoryDistribution) */}
            <div className="relative h-[250px] w-full flex items-center justify-center my-1">
              {totalRecords === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-gray-400 text-xs">
                  <Activity className="w-8 h-8 mb-2 stroke-1 text-gray-300 dark:text-zinc-600" />
                  <p>{t('reports.noEntityRecordsFound', 'No entity records found')}</p>
                </div>
              ) : (
                <>
                  {/* Center Donut Label */}
                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none z-0">
                    <span className="text-2xl font-bold text-gray-900 dark:text-zinc-100">
                      {reportsChartTab === 'dataset' ? totalRecords.toLocaleString() : `${activePct}%`}
                    </span>
                    <span className="text-[11px] text-gray-500 dark:text-zinc-400 font-medium">
                      {reportsChartTab === 'dataset' ? t('reports.donutTotalRecords', 'Total Records') : t('reports.donutOperational', 'Operational')}
                    </span>
                  </div>

                  <div className="w-full h-full relative z-10">
                    <ResponsiveContainer width="100%" height="100%" key={`rep-dist-${reportsChartTab}`}>
                      <PieChart>
                        <Pie
                          data={
                            reportsChartTab === 'dataset'
                              ? (compositionData.length > 0 ? compositionData : [{ name: 'No Data', count: 1, percentage: 0, fillColor: '#9CA3AF' }]).map(c => ({
                                  name: c.name,
                                  fullName: c.name,
                                  count: Number(c.count) || 0,
                                  percentage: c.percentage || 0,
                                  fill: c.fillColor || '#003E83'
                                }))
                              : statusBreakdownData.map(s => ({
                                  name: s.name,
                                  fullName: s.name,
                                  count: Number(s.count) || 0,
                                  percentage: s.percentage || 0,
                                  fill: s.color || '#10B981'
                                }))
                          }
                          dataKey="count"
                          nameKey="fullName"
                          cx="50%"
                          cy="50%"
                          innerRadius={65}
                          outerRadius={100}
                          paddingAngle={3}
                          stroke="none"
                          isAnimationActive={true}
                          animationDuration={600}
                          animationEasing="ease-out"
                        >
                          {(reportsChartTab === 'dataset'
                            ? (compositionData.length > 0 ? compositionData.map(c => c.fillColor || '#003E83') : ['#9CA3AF'])
                            : statusBreakdownData.map(s => s.color || '#10B981')
                          ).map((color, index) => (
                            <Cell key={`cell-${index}`} fill={color} />
                          ))}
                        </Pie>
                        <Tooltip
                          wrapperStyle={{ zIndex: 50, pointerEvents: 'none' }}
                          content={({ active, payload }) => {
                            if (active && payload && payload.length) {
                              const data = payload[0].payload;
                              return (
                                <div className="bg-[var(--color-white)] dark:bg-zinc-900 border border-gray-200 dark:border-zinc-700 p-2.5 rounded-md shadow-md text-xs space-y-1">
                                  <p className="font-semibold text-gray-900 dark:text-zinc-100 flex items-center gap-1.5">
                                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: data.fill }} />
                                    {data.fullName || data.name}
                                  </p>
                                  <div className="flex items-center gap-3 pt-1 border-t border-gray-100 dark:border-zinc-800">
                                    <span className="text-gray-900 dark:text-zinc-100 font-bold">
                                      {data.count.toLocaleString()} {data.count === 1 ? t('reports.tooltipSingleRecord', 'record') : t('reports.tooltipPluralRecords', 'records')}
                                    </span>
                                    <span className="text-blue-600 dark:text-blue-400 font-semibold">
                                      ({data.percentage}%)
                                    </span>
                                  </div>
                                </div>
                              );
                            }
                            return null;
                          }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </>
              )}
            </div>

            {/* Legend / Breakdown Grid (CategoryDistribution design) */}
            <div className="grid grid-cols-2 gap-x-3 gap-y-2 pt-2 border-t border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)]">
              {reportsChartTab === 'dataset' ? (
                <>
                  {compositionData.slice(0, 6).map((item) => (
                    <div key={item.name} className="flex items-center justify-between text-xs min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0 pr-1">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: item.fillColor }} />
                        <span className="text-gray-700 dark:text-zinc-300 font-medium truncate text-[11px]">
                          {item.name}
                        </span>
                      </div>
                      <span className="text-gray-500 dark:text-zinc-400 text-[10px] font-semibold shrink-0">
                        {item.percentage}% <span className="font-normal text-gray-400">({item.count})</span>
                      </span>
                    </div>
                  ))}
                  {compositionData.length === 0 && (
                    <p className="text-xs text-gray-400 col-span-2 text-center py-2">
                      {t('reports.noCompositionRecordsFound', 'No composition records found')}
                    </p>
                  )}
                </>
              ) : (
                <>
                  {statusBreakdownData.map((item) => (
                    <div key={item.name} className="flex items-center justify-between text-xs min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0 pr-1">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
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
                      <span className="w-2.5 h-2.5 rounded-full shrink-0 bg-purple-500" />
                      <span className="text-gray-700 dark:text-zinc-300 font-medium truncate text-[11px]">
                        {t('reports.totalEntitiesLabel', 'Total Entities')}
                      </span>
                    </div>
                    <span className="text-purple-600 dark:text-purple-400 text-[10px] font-semibold shrink-0">
                      {totalRecords.toLocaleString()}
                    </span>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 5. Platform Traffic Overview Chart */}
      <div className={`w-full bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] rounded-md shadow-xs border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] p-4 sm:p-6 mb-6 sm:mb-8 transition-opacity duration-200 ${isLoading ? 'opacity-60' : ''}`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 pb-3 border-b border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)]">
          <div>
            <h3 className="font-semibold text-sm md:text-base text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#003E83] dark:text-blue-400" />
              <span>{t('reports.chartTrafficTitle', { timeframe: timeframeLabel }, `Platform Traffic Overview (${timeframeLabel})`)}</span>
            </h3>
            <p className="text-xs text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mt-0.5">
              {trafficSubtitle}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-1 rounded-md border border-emerald-200 dark:border-emerald-900/50">
              <TrendingUp className="w-3.5 h-3.5" />
              {t('reports.badgeTotalTraffic', { count: totalTrafficCount.toLocaleString(), timeframe: timeframeLabel }, `${totalTrafficCount.toLocaleString()} Total Traffic Events (${timeframeLabel})`)}
            </span>
          </div>
        </div>

        {/* Legend */}
        <div className="flex flex-wrap items-center gap-4 mb-4 text-xs text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)]">
          <span className="flex items-center gap-1.5 font-medium">
            <span className="w-3 h-3 rounded-full bg-[#003E83]" />
            {t('reports.legendSessionTraffic', 'Sessions & Logins')}
          </span>
          <span className="flex items-center gap-1.5 font-medium">
            <span className="w-3 h-3 rounded-full bg-[#10b981]" />
            {t('reports.legendActivityTraffic', 'Platform Activity')}
          </span>
        </div>

        <div className="h-72 w-full relative">
          {trafficData.every((d) => (d.totalTraffic || 0) === 0) && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center text-gray-400 text-xs pointer-events-none">
              <Activity className="w-8 h-8 mb-2 stroke-1 text-gray-300 dark:text-zinc-600" />
              <p>{t('reports.noDataForPeriod', 'No data for this period')}</p>
            </div>
          )}
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={trafficData} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="reportSessionGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#003E83" stopOpacity={0.28} />
                  <stop offset="95%" stopColor="#003E83" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="reportActivityGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10b981" stopOpacity={0.32} />
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" opacity={0.15} vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 12, fill: '#6B7280' }}
                axisLine={{ stroke: '#D1D5DB' }}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 12, fill: '#6B7280' }}
                axisLine={false}
                tickLine={false}
                width={36}
                domain={[0, (dataMax) => (Number.isFinite(dataMax) && dataMax > 5 ? Math.ceil(dataMax * 1.15) : 5)]}
                allowDecimals={false}
              />
              <Tooltip
                content={({ active, payload, label }) => {
                  if (active && payload && payload.length) {
                    const row = payload[0]?.payload || {};
                    const sess = row.sessionTraffic ?? 0;
                    const act = row.activityTraffic ?? 0;
                    const tot = row.totalTraffic ?? (sess + act);
                    return (
                      <div className="bg-[var(--color-white)] dark:bg-zinc-900 border border-gray-200 dark:border-zinc-700 p-3 rounded-md shadow-md text-xs space-y-1.5 min-w-[200px]">
                        <div className="flex items-center justify-between border-b border-gray-100 dark:border-zinc-800 pb-1">
                          <p className="font-bold text-gray-900 dark:text-zinc-100">{label} ({timeframeLabel})</p>
                          <span className="font-semibold text-gray-500 dark:text-zinc-400">
                            {tot} {t('reports.tooltipTrafficTotal', 'total')}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-3 text-gray-600 dark:text-zinc-300">
                          <span className="flex items-center gap-1.5">
                            <span className="w-2.5 h-2.5 rounded-full bg-[#003E83]" />
                            {t('reports.tooltipSessionTraffic', 'Sessions & Logins:')}
                          </span>
                          <span className="font-bold text-[#003E83] dark:text-blue-400">
                            {sess}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-3 text-gray-600 dark:text-zinc-300">
                          <span className="flex items-center gap-1.5">
                            <span className="w-2.5 h-2.5 rounded-full bg-[#10b981]" />
                            {t('reports.tooltipActivityTraffic', 'Platform Activity:')}
                          </span>
                          <span className="font-bold text-[#10b981]">
                            {act}
                          </span>
                        </div>
                      </div>
                    );
                  }
                  return null;
                }}
              />
              <Area
                type="monotone"
                dataKey="sessionTraffic"
                stroke="#003E83"
                strokeWidth={2.5}
                fill="url(#reportSessionGrad)"
                dot={{ r: 3.5, fill: '#003E83' }}
                activeDot={{ r: 6 }}
                name={t('reports.legendSessionTraffic', 'Sessions & Logins')}
                isAnimationActive={true}
                animationDuration={800}
                animationEasing="ease-out"
              />
              <Area
                type="monotone"
                dataKey="activityTraffic"
                stroke="#10b981"
                strokeWidth={2.5}
                fill="url(#reportActivityGrad)"
                dot={{ r: 3.5, fill: '#10b981' }}
                activeDot={{ r: 6 }}
                name={t('reports.legendActivityTraffic', 'Platform Activity')}
                isAnimationActive={true}
                animationDuration={800}
                animationEasing="ease-out"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* 6. Detailed reports (phase 3) */}
      <ReportInsights params={scopeParams} ready={rangeReady} t={t} />
    </div>
  );
}
