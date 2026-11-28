import { useState, useEffect, useMemo, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ShieldAlert,
  Activity,
  Globe,
  MonitorSmartphone,
  AlertTriangle,
  Ban,
  ShieldCheck,
  Search,
  ChevronDown,
  RotateCcw,
  Users,
  Mail,
  Laptop,
  CheckCircle2,
  Loader2,
  Cpu,
  Filter
} from 'lucide-react';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend
} from 'recharts';
import securityService from '../../services/securityService';
import { useAlert } from '../../context/AlertContext';
import { useLanguage } from '../../i18n';
import useRealtimeSync from '../../hooks/useRealtimeSync';
import { getPageCache, setPageCache } from '../../utils/pageCache';

const BROWSER_COLORS = [
  '#ef4444', // Rose/Red (often top attacker)
  '#f97316', // Orange
  '#f59e0b', // Amber
  '#3b82f6', // Blue
  '#6366f1', // Indigo
  '#10b981', // Emerald
  '#8b5cf6', // Purple
  '#06b6d4', // Cyan
  '#64748b', // Slate
];

const COUNTRY_COLORS = [
  '#3B82F6', // blue-500
  '#6366F1', // indigo-500
  '#8B5CF6', // purple-500
  '#06B6D4', // cyan-500
  '#10B981', // emerald-500
  '#F59E0B', // amber-500
  '#F43F5E', // rose-500
  '#14B8A6', // teal-500
  '#0284C7', // sky-600
  '#6D28D9', // purple-700
];

export default function SecurityAnalytics() {
  const { t } = useLanguage();
  const { showConfirm, showSuccess, showError } = useAlert();

  const cached = getPageCache('security_analytics_data');
  const [analytics, setAnalytics] = useState(() => cached || null);
  const [isLoading, setIsLoading] = useState(() => !cached);
  const [timeframe, setTimeframe] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [riskFilter, setRiskFilter] = useState('all');

  const fetchAnalytics = useCallback(async (isSilent = false) => {
    if (!isSilent && !getPageCache('security_analytics_data')) {
      setIsLoading(true);
    }
    try {
      const res = await securityService.getAnalytics({
        timeframe,
        status: statusFilter,
      });
      if (res?.success && res?.data) {
        setAnalytics(res.data);
        if (timeframe === 'all' && statusFilter === 'all') {
          setPageCache('security_analytics_data', res.data);
        }
      }
    } catch (err) {
      console.error('Failed to load security analytics:', err);
    } finally {
      if (!isSilent) setIsLoading(false);
    }
  }, [timeframe, statusFilter]);

  useEffect(() => {
    fetchAnalytics(false);
  }, [fetchAnalytics]);

  useRealtimeSync(
    () => fetchAnalytics(true),
    15000,
    ['security_updated']
  );

  const overview = analytics?.overview || {};
  const trafficSeries = useMemo(() => analytics?.traffic_series || [], [analytics]);
  const topCountries = useMemo(() => analytics?.top_countries || [], [analytics]);
  const topCountriesChartData = useMemo(() => {
    return topCountries.slice(0, 10).map((c, idx) => {
      const fullName = c.country || 'Unknown Region';
      const shortName = fullName.length > 15 ? `${fullName.slice(0, 14)}…` : fullName;
      return {
        ...c,
        rank: idx + 1,
        fullName,
        name: shortName,
        displayValue: Number(c.failed_attempts || c.attempts || 0),
      };
    });
  }, [topCountries]);
  const browserVersions = useMemo(() => analytics?.browser_versions || [], [analytics]);
  const topAttackers = useMemo(() => analytics?.top_attackers || [], [analytics]);
  const topTargetedEmails = useMemo(() => (analytics?.top_targeted_emails || []).slice(0, 7), [analytics]);
  const highlights = analytics?.summary_highlights || {};

  const filteredAttackers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return topAttackers.filter((item) => {
      const matchesRisk =
        riskFilter === 'all' ||
        (riskFilter === 'old_browser' && (item.is_outdated_browser || item.is_bot)) ||
        (riskFilter === 'blocked' && item.is_blocked) ||
        (riskFilter === 'critical' && (item.risk_level === 'Critical' || item.failed_attempts >= 6));

      const matchesSearch =
        !q ||
        (item.ip_address || '').toLowerCase().includes(q) ||
        (item.country || '').toLowerCase().includes(q) ||
        (item.primary_email || '').toLowerCase().includes(q) ||
        (item.browser_label || '').toLowerCase().includes(q) ||
        (item.target_emails || []).some((e) => e.toLowerCase().includes(q));

      return matchesRisk && matchesSearch;
    });
  }, [topAttackers, searchQuery, riskFilter]);

  const handleToggleBlockIp = async (attacker) => {
    const ip = attacker.ip_address;
    if (!ip || ip === 'Unknown') return;

    if (attacker.is_blocked) {
      const ok = await showConfirm({
        title: t('security.unblockIpConfirmTitle', 'Unblock IP Address'),
        message: t('security.unblockIpConfirmMsg', 'Are you sure you want to unblock IP address "{ip}"?').replace('{ip}', ip),
        confirmText: t('security.unblockIpConfirmBtn', 'Unblock IP'),
        type: 'warning',
      });
      if (!ok) return;
      try {
        await securityService.unblockIp(ip);
        showSuccess(t('security.unblockIpSuccess', 'IP address {ip} is now unblocked.').replace('{ip}', ip));
        fetchAnalytics(true);
      } catch (err) {
        showError(err.message || 'Failed to unblock IP.');
      }
    } else {
      const ok = await showConfirm({
        title: t('security.blockIpConfirmTitle', 'Block IP Address'),
        message: t('security.blockIpConfirmMsg', 'Are you sure you want to block IP address "{ip}"? All login requests and access from this IP will be immediately rejected.').replace('{ip}', ip),
        confirmText: t('security.blockIpConfirmBtn', 'Block IP'),
        type: 'danger',
      });
      if (!ok) return;
      try {
        await securityService.blockIp(ip, `Blocked from Security Analysis (${attacker.failed_attempts} failed attempts)`);
        showSuccess(t('security.blockIpSuccess', 'IP address {ip} has been blocked.').replace('{ip}', ip));
        fetchAnalytics(true);
      } catch (err) {
        showError(err.message || 'Failed to block IP.');
      }
    }
  };

  const handleResetFilters = () => {
    setTimeframe('all');
    setStatusFilter('all');
    setSearchQuery('');
    setRiskFilter('all');
  };

  const donutData = useMemo(() => {
    if (browserVersions.length === 0) {
      return [{ name: 'No Data', attempts: 1, percentage: 0, is_outdated: false, is_bot: false, empty: true }];
    }
    return browserVersions.slice(0, 8);
  }, [browserVersions]);

  return (
    <div className="space-y-6">
      {/* 1. Standard Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-bold text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] tracking-tight">
              {t('security.analyticsTitle', 'Security Threat & Traffic Analysis')}
            </h1>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/60">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              {t('security.liveSync', 'Live Auto-Sync')}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mt-1">
            {t('security.analyticsSubtitle', 'Analyze attempt traffic, top origin countries, outdated attacker browser versions, and complete incident summaries.')}
          </p>
        </div>

        <div className="flex items-center gap-2.5 sm:gap-3 flex-wrap">
          <Link
            to="/security"
            className="flex items-center justify-center gap-1.5 md:gap-2 px-4 py-2 text-xs md:text-sm font-medium rounded-md border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] hover:bg-gray-100 dark:hover:bg-gray-800 text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] shadow-xs transition-colors cursor-pointer shrink-0 w-full sm:w-auto"
          >
            <ArrowLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span>{t('security.backToAlerts', 'Back to Security Alerts')}</span>
          </Link>
        </div>
      </div>

      {isLoading && !analytics ? (
        <div className="p-16 bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] rounded-md border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] flex flex-col items-center justify-center gap-3 text-slate-500">
          <Loader2 className="w-7 h-7 animate-spin text-[#003E83] dark:text-blue-400" />
          <p className="text-sm font-medium">{t('security.loadingAnalytics', 'Analyzing login traffic, countries, and browser fingerprints...')}</p>
        </div>
      ) : (
        <>
          {/* KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] rounded-md p-5 border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] shadow-xs flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-zinc-400">
                  {t('security.kpiTotalTraffic', 'Total Attempt Traffic')}
                </p>
                <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1">
                  {(overview.total_attempts ?? 0).toLocaleString()}
                </p>
                <p className="text-[11px] text-rose-600 dark:text-rose-400 mt-1 font-medium">
                  {(overview.failed_attempts ?? 0).toLocaleString()} {t('security.failedLabel', 'failed')} · {(overview.successful_attempts ?? 0).toLocaleString()} {t('security.successLabel', 'success')}
                </p>
              </div>
              <div className="p-3 rounded-md bg-blue-50 dark:bg-blue-950/40 text-[#003E83] dark:text-blue-400">
                <Activity className="w-5 h-5" />
              </div>
            </div>

            <div className="bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] rounded-md p-5 border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] shadow-xs flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-zinc-400">
                  {t('security.kpiUniqueSources', 'Unique Attacking IPs')}
                </p>
                <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1">
                  {(overview.unique_ips ?? 0).toLocaleString()}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1">
                  {topCountries.length} {t('security.countriesDetected', 'countries / regions detected')}
                </p>
              </div>
              <div className="p-3 rounded-md bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400">
                <Globe className="w-5 h-5" />
              </div>
            </div>

            <div className="bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] rounded-md p-5 border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] shadow-xs flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-zinc-400">
                  {t('security.kpiOldBrowsers', 'Old / Bot Browser Attempts')}
                </p>
                <p className="text-2xl font-bold text-amber-600 dark:text-amber-400 mt-1">
                  {(overview.outdated_browser_attempts ?? 0).toLocaleString()}
                </p>
                <p className="text-[11px] text-amber-700 dark:text-amber-300 mt-1 font-medium">
                  {overview.outdated_browser_pct ?? 0}% {t('security.ofTrafficOldClient', 'of traffic uses old/script clients')}
                </p>
              </div>
              <div className="p-3 rounded-md bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400">
                <MonitorSmartphone className="w-5 h-5" />
              </div>
            </div>

            <div className="bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] rounded-md p-5 border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] shadow-xs flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-zinc-400">
                  {t('security.kpiDefenseStatus', 'Blocked IPs & High Risk')}
                </p>
                <p className="text-2xl font-bold text-rose-600 dark:text-rose-400 mt-1">
                  {(overview.blocked_ips_count ?? 0).toLocaleString()}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1">
                  {(overview.high_risk_alerts ?? 0).toLocaleString()} {t('security.highRiskAlerts', 'high-risk alerts')} · {(overview.unread_alerts ?? 0).toLocaleString()} {t('security.unreadLabel', 'unread')}
                </p>
              </div>
              <div className="p-3 rounded-md bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400">
                <ShieldAlert className="w-5 h-5" />
              </div>
            </div>
          </div>

          {/* Analytics Filters Toolbar */}
          <div className="bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] rounded-md shadow-xs border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] px-4 md:px-6 py-3.5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="flex items-center gap-2">
                <Filter className="w-4 h-4 text-[#003E83] dark:text-blue-400 shrink-0" />
                <span className="text-sm font-bold text-[var(--color-text-primary-light)] dark:text-[var(--color-white)]">
                  {t('ratings.filterAnalytics', 'Filter Analytics')}
                </span>
                <span className="text-xs text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)]">
                  ({(overview.total_attempts ?? 0).toLocaleString()} {t('security.attemptsLabel', 'attempts')})
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                <div className="relative w-full sm:w-auto">
                  <select
                    value={timeframe}
                    onChange={(e) => setTimeframe(e.target.value)}
                    className="appearance-none w-full sm:w-auto pl-3.5 pr-8 py-2 border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] rounded-md bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] text-xs md:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[var(--color-input)] focus:border-transparent cursor-pointer shadow-xs"
                  >
                    <option value="all">{t('security.tfAll', 'All Time')}</option>
                    <option value="24h">{t('security.tf24h', 'Last 24 Hours')}</option>
                    <option value="7d">{t('security.tf7d', 'Last 7 Days')}</option>
                    <option value="30d">{t('security.tf30d', 'Last 30 Days')}</option>
                    <option value="year">{t('security.tfYear', 'This Year')}</option>
                  </select>
                  <ChevronDown className="w-4 h-4 text-[var(--color-text-muted-light)] dark:text-[var(--color-text-secondary-dark)] pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
                </div>

                <div className="relative w-full sm:w-auto">
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="appearance-none w-full sm:w-auto pl-3.5 pr-8 py-2 border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] rounded-md bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] text-xs md:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[var(--color-input)] focus:border-transparent cursor-pointer shadow-xs"
                  >
                    <option value="all">{t('security.filterAllAttempts', 'All Traffic')}</option>
                    <option value="failed">{t('security.filterFailedOnly', 'Failed Attempts Only')}</option>
                    <option value="blocked">{t('security.filterBlockedIpsOnly', 'Blocked IPs Only')}</option>
                    <option value="unread">{t('security.filterUnreadOnly', 'Unread Alerts Only')}</option>
                  </select>
                  <ChevronDown className="w-4 h-4 text-[var(--color-text-muted-light)] dark:text-[var(--color-text-secondary-dark)] pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
                </div>

                {(timeframe !== 'all' || statusFilter !== 'all') && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs md:text-sm font-medium rounded-md border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] hover:bg-gray-100 dark:hover:bg-gray-800 shadow-xs transition-colors cursor-pointer w-full sm:w-auto"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{t('common.reset', 'Reset')}</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* 1. Traffic for Who Attempts In (Timeline + Top Sources) */}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            <div className="xl:col-span-2 bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] rounded-md border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] p-5 shadow-xs">
              <div className="flex items-center justify-between gap-2 mb-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Activity className="w-4 h-4 text-[#003E83] dark:text-blue-400" />
                    <span>{t('security.trafficChartTitle', 'Attempt Traffic Over Time')}</span>
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                    {t('security.trafficChartSub', 'Volume of failed login attacks, successful logins, and generated security alerts')}
                  </p>
                </div>
              </div>

              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={trafficSeries} margin={{ top: 10, right: 12, left: -15, bottom: 0 }}>
                    <defs>
                      <linearGradient id="secFailedGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#ef4444" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#ef4444" stopOpacity={0.02} />
                      </linearGradient>
                      <linearGradient id="secSuccessGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                      </linearGradient>
                      <linearGradient id="secAlertGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#f59e0b" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{
                        borderRadius: '8px',
                        border: '1px solid #e2e8f0',
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Area
                      type="monotone"
                      dataKey="failed"
                      name={t('security.seriesFailed', 'Failed Attempts')}
                      stroke="#ef4444"
                      strokeWidth={2}
                      fill="url(#secFailedGrad)"
                    />
                    <Area
                      type="monotone"
                      dataKey="alerts"
                      name={t('security.seriesAlerts', 'Security Alerts')}
                      stroke="#f59e0b"
                      strokeWidth={2}
                      fill="url(#secAlertGrad)"
                    />
                    <Area
                      type="monotone"
                      dataKey="success"
                      name={t('security.seriesSuccess', 'Successful Logins')}
                      stroke="#10b981"
                      strokeWidth={2}
                      fill="url(#secSuccessGrad)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Who Attempts In - Top Source IPs */}
            <div className="bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] rounded-md border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] p-5 shadow-xs flex flex-col">
              <div className="mb-3">
                <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Users className="w-4 h-4 text-rose-500" />
                  <span>{t('security.whoAttemptsTitle', 'Who Attempts In (Top Sources)')}</span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                  {t('security.whoAttemptsSub', 'Highest-volume source IPs & targeted accounts')}
                </p>
              </div>

              <div className="flex-1 space-y-2.5 overflow-y-auto max-h-72 pr-1">
                {topAttackers.length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-400">
                    {t('security.noTrafficRecorded', 'No login attempt traffic recorded yet.')}
                  </div>
                ) : (
                  topAttackers.slice(0, 6).map((src, idx) => (
                    <div
                      key={`${src.ip_address}-${idx}`}
                      className="p-3 rounded-md border border-slate-200/80 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-900/50 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                            {src.ip_address}
                          </span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 font-medium">
                            {src.country}
                          </span>
                          {src.is_blocked && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-red-600 text-white font-bold">
                              {t('security.badgeBlocked', 'Blocked')}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-zinc-400 truncate mt-1">
                          {src.primary_email} · {src.browser_label}
                          {src.is_outdated_browser && (
                            <span className="ml-1 text-amber-600 dark:text-amber-400 font-semibold">
                              ({t('security.oldClientTag', 'Old/Bot')})
                            </span>
                          )}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="inline-block px-2 py-0.5 rounded text-xs font-bold bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800/50">
                          {src.failed_attempts} {t('security.triesShort', 'tries')}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* 2. BarChart for Top Countries + Donut Chart for Browser Versions */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Top Countries BarChart */}
            <div className="bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] rounded-md shadow-sm border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-4 pb-3 border-b border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)]">
                  <div>
                    <h3 className="font-semibold text-sm md:text-base text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] flex items-center gap-2">
                      <Globe className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                      <span>{t('security.topCountriesTitle', 'Top Countries')}</span>
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 border border-blue-200/60 dark:border-blue-900/60">
                        {t('security.seriesFailed', 'Failed Attempts')}
                      </span>
                    </h3>
                    <p className="text-xs text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mt-0.5">
                      {t('security.topCountriesSub', 'Geographic origin of authentication attempts and blocked IPs')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => document.getElementById('security-summary-table')?.scrollIntoView({ behavior: 'smooth' })}
                    className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer shrink-0"
                  >
                    {t('dashboard.viewAll', 'View All')}
                  </button>
                </div>

                <div className="h-[320px] w-full pt-1">
                  {topCountriesChartData.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-gray-400 text-xs">
                      <Globe className="w-8 h-8 mb-2 stroke-1 text-gray-300 dark:text-zinc-600" />
                      <p>{t('security.noCountryData', 'No country origin data available yet.')}</p>
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={topCountriesChartData}
                        layout="vertical"
                        margin={{ top: 5, right: 25, left: 10, bottom: 5 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#E5E7EB" />
                        <XAxis
                          type="number"
                          allowDecimals={false}
                          tick={{ fontSize: 11, fill: '#6B7280' }}
                          axisLine={{ stroke: '#E5E7EB' }}
                          tickLine={false}
                          tickFormatter={(val) => val >= 1000 ? `${(val / 1000).toFixed(val >= 10000 ? 0 : 1)}k` : val}
                        />
                        <YAxis
                          type="category"
                          dataKey="name"
                          width={110}
                          tick={{ fontSize: 11, fill: '#6B7280' }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          content={({ active, payload }) => {
                            if (active && payload && payload.length) {
                              const data = payload[0].payload;
                              return (
                                <div className="bg-[var(--color-white)] dark:bg-zinc-900 border border-gray-200 dark:border-zinc-700 p-2.5 rounded-md shadow-md text-xs space-y-1.5 min-w-[190px]">
                                  <div className="flex items-center justify-between gap-2 border-b border-gray-100 dark:border-zinc-800 pb-1">
                                    <span className="font-bold text-blue-600 dark:text-blue-400">#{data.rank}</span>
                                    <span className="text-[11px] font-mono font-semibold text-gray-500 dark:text-zinc-400">{data.country_code || 'UN'}</span>
                                  </div>
                                  <p className="font-semibold text-gray-900 dark:text-zinc-100">
                                    {data.fullName}
                                  </p>
                                  <div className="flex items-center justify-between text-xs pt-0.5">
                                    <span className="text-gray-500 dark:text-zinc-400">{t('security.seriesFailed', 'Failed Attempts')}:</span>
                                    <span className="font-bold text-blue-600 dark:text-blue-400 text-sm">
                                      {data.displayValue.toLocaleString()}
                                    </span>
                                  </div>
                                  <div className="flex items-center justify-between text-[11px] pt-1 border-t border-gray-100 dark:border-zinc-800 text-gray-500 dark:text-zinc-400">
                                    <span>{data.unique_ips} {t('security.thUniqueIps', 'Unique IPs')}</span>
                                    <span className="text-rose-500 font-semibold">{data.blocked_ips} {t('security.badgeBlocked', 'Blocked')}</span>
                                  </div>
                                </div>
                              );
                            }
                            return null;
                          }}
                        />
                        <Bar
                          dataKey="displayValue"
                          name={t('security.seriesFailed', 'Failed Attempts')}
                          radius={[0, 4, 4, 0]}
                          barSize={18}
                          isAnimationActive={true}
                          animationDuration={600}
                          animationEasing="ease-out"
                        >
                          {topCountriesChartData.map((_, index) => (
                            <Cell key={`country-cell-${index}`} fill={COUNTRY_COLORS[index % COUNTRY_COLORS.length]} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>
            </div>

            {/* Browser & Version Donut Chart */}
            <div className="bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] rounded-md border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] p-5 shadow-xs">
              <div className="flex items-start justify-between gap-2 mb-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Laptop className="w-4 h-4 text-amber-500" />
                    <span>{t('security.browserDonutTitle', 'Browser & Version Distribution (Most Attempts)')}</span>
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                    {t('security.browserDonutSub', 'Detects old/outdated browser versions and automated scripts commonly used by attackers')}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={donutData}
                        dataKey="attempts"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={56}
                        outerRadius={88}
                        paddingAngle={3}
                      >
                        {donutData.map((entry, idx) => (
                          <Cell
                            key={`browser-cell-${idx}`}
                            fill={
                              entry.empty
                                ? '#cbd5e1'
                                : entry.is_outdated || entry.is_bot
                                  ? BROWSER_COLORS[idx % 3]
                                  : BROWSER_COLORS[(idx % (BROWSER_COLORS.length - 3)) + 3]
                            }
                          />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(val, name, props) => {
                          const p = props?.payload;
                          if (p?.empty) return ['0', 'No Data'];
                          return [`${val} attempts (${p?.percentage ?? 0}%) — ${p?.risk_tag || ''}`, name];
                        }}
                        contentStyle={{ borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '12px' }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>

                {/* Browser Version Breakdown List */}
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {browserVersions.length === 0 ? (
                    <p className="text-xs text-slate-400 text-center py-6">
                      {t('security.noBrowserData', 'No browser user-agent data recorded yet.')}
                    </p>
                  ) : (
                    browserVersions.map((b, idx) => {
                      const dotColor = b.is_outdated || b.is_bot
                        ? BROWSER_COLORS[idx % 3]
                        : BROWSER_COLORS[(idx % (BROWSER_COLORS.length - 3)) + 3];
                      return (
                        <div
                          key={`${b.name}-${idx}`}
                          className="p-2.5 rounded-md border border-slate-200/70 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-900/50 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: dotColor }}
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-semibold text-slate-800 dark:text-zinc-100 truncate">
                                  {b.name}
                                </span>
                                {(b.is_outdated || b.is_bot) ? (
                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60">
                                    {b.is_bot ? t('security.tagBotScript', 'Bot/Script') : t('security.tagOldVersion', 'Old Version')}
                                  </span>
                                ) : (
                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400">
                                    {t('security.tagModern', 'Modern')}
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                                {b.failed_attempts} {t('security.failedLabel', 'failed')} / {b.attempts} {t('security.totalLabel', 'total')}
                              </p>
                            </div>
                          </div>
                          <span className="font-bold text-slate-900 dark:text-white shrink-0">
                            {b.percentage}%
                          </span>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* 3. Summary Highlights & Targeted Accounts */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Key Threat Intelligence Summary List */}
            <div className="bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] rounded-md border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] p-5 shadow-xs space-y-3">
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Cpu className="w-4 h-4 text-[#003E83] dark:text-blue-400" />
                <span>{t('security.intelSummaryTitle', 'Security Summary Highlights')}</span>
              </h2>

              <ul className="space-y-2.5 text-xs">
                <li className="p-3 rounded-md bg-slate-50 dark:bg-zinc-900/60 border border-slate-200/70 dark:border-zinc-800 flex items-start gap-2.5">
                  <Globe className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-slate-800 dark:text-zinc-100">
                      {t('security.hlTopCountry', 'Top Origin Country')}
                    </p>
                    <p className="text-slate-500 dark:text-zinc-400 mt-0.5">
                      {highlights.top_country
                        ? `${highlights.top_country.country} (${highlights.top_country.attempts} attempts from ${highlights.top_country.unique_ips} IP(s))`
                        : t('security.noDataYet', 'No data recorded yet')}
                    </p>
                  </div>
                </li>

                <li className="p-3 rounded-md bg-slate-50 dark:bg-zinc-900/60 border border-slate-200/70 dark:border-zinc-800 flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-slate-800 dark:text-zinc-100">
                      {t('security.hlTopAttacker', 'Highest-Attempt Source IP')}
                    </p>
                    <p className="text-slate-500 dark:text-zinc-400 mt-0.5">
                      {highlights.top_attacker
                        ? `${highlights.top_attacker.ip_address} (${highlights.top_attacker.failed_attempts} failed · ${highlights.top_attacker.country})`
                        : t('security.noDataYet', 'No data recorded yet')}
                    </p>
                  </div>
                </li>

                <li className="p-3 rounded-md bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-900/40 flex items-start gap-2.5">
                  <MonitorSmartphone className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-slate-800 dark:text-zinc-100">
                      {t('security.hlOldBrowser', 'Most Frequent Old / Attacker Client')}
                    </p>
                    <p className="text-slate-600 dark:text-zinc-300 mt-0.5">
                      {highlights.top_outdated_browser
                        ? `${highlights.top_outdated_browser.name} (${highlights.top_outdated_browser.attempts} attempts · ${highlights.top_outdated_browser.risk_tag})`
                        : highlights.top_browser_version
                          ? `${highlights.top_browser_version.name} (${highlights.top_browser_version.attempts} attempts)`
                          : t('security.noDataYet', 'No data recorded yet')}
                    </p>
                  </div>
                </li>

                <li className="p-3 rounded-md bg-slate-50 dark:bg-zinc-900/60 border border-slate-200/70 dark:border-zinc-800 flex items-start gap-2.5">
                  <Mail className="w-4 h-4 text-indigo-500 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-slate-800 dark:text-zinc-100">
                      {t('security.hlTargetEmail', 'Most Targeted Account')}
                    </p>
                    <p className="text-slate-500 dark:text-zinc-400 mt-0.5 break-all">
                      {highlights.most_targeted_email
                        ? `${highlights.most_targeted_email.email} (${highlights.most_targeted_email.failed_attempts} failed across ${highlights.most_targeted_email.unique_ips} IP(s))`
                        : t('security.noDataYet', 'No data recorded yet')}
                    </p>
                  </div>
                </li>
              </ul>
            </div>

            {/* Most Targeted Email Accounts */}
            <div className="lg:col-span-2 bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] rounded-md border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] p-5 shadow-xs">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Mail className="w-4 h-4 text-indigo-500" />
                    <span>{t('security.targetedAccountsTitle', 'Most Targeted Accounts Summary')}</span>
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                    {t('security.targetedAccountsSub', 'User & administrator accounts targeted by login attempts')}
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-zinc-800 text-slate-500 dark:text-zinc-400 uppercase text-[11px]">
                      <th className="py-2.5 px-3 font-semibold">{t('security.thAccountEmail', 'Account Email')}</th>
                      <th className="py-2.5 px-3 font-semibold text-right">{t('security.thTotalTries', 'Total Tries')}</th>
                      <th className="py-2.5 px-3 font-semibold text-right">{t('security.thFailedTries', 'Failed')}</th>
                      <th className="py-2.5 px-3 font-semibold text-right">{t('security.thUniqueIps', 'Unique IPs')}</th>
                      <th className="py-2.5 px-3 font-semibold text-right">{t('security.thLastAttempt', 'Last Attempt')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/80">
                    {topTargetedEmails.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-400">
                          {t('security.noTargetAccounts', 'No targeted account attempts recorded.')}
                        </td>
                      </tr>
                    ) : (
                      topTargetedEmails.map((row, idx) => (
                        <tr key={`${row.email}-${idx}`} className="hover:bg-slate-50/70 dark:hover:bg-zinc-900/40">
                          <td className="py-2.5 px-3 font-medium text-slate-800 dark:text-zinc-100 break-all">
                            {row.email}
                          </td>
                          <td className="py-2.5 px-3 text-right text-slate-600 dark:text-zinc-300 font-medium">
                            {row.total_attempts}
                          </td>
                          <td className="py-2.5 px-3 text-right font-bold text-rose-600 dark:text-rose-400">
                            {row.failed_attempts}
                          </td>
                          <td className="py-2.5 px-3 text-right text-slate-600 dark:text-zinc-300">
                            {row.unique_ips}
                          </td>
                          <td className="py-2.5 px-3 text-right text-slate-500 dark:text-zinc-400 whitespace-nowrap">
                            {row.last_seen ? new Date(row.last_seen).toLocaleString() : '—'}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* 4. Full List Summary About All Attacking Sources & Traffic */}
          <div id="security-summary-table" className="bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] rounded-md border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] shadow-xs overflow-hidden">
            <div className="p-5 border-b border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-[#003E83] dark:text-blue-400" />
                  <span>{t('security.fullSummaryTitle', 'Complete Security Traffic & Attacker Summary List')}</span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                  {t('security.fullSummarySub', 'Every source IP, country, browser version (including old/bot clients), attempt totals, and defense action')}
                </p>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={t('security.searchSummaryPlaceholder', 'Search IP, country, email, browser...')}
                    className="pl-8 pr-3 py-1.5 text-xs rounded-md border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] bg-slate-50 dark:bg-zinc-900 text-slate-800 dark:text-zinc-200 focus:outline-none focus:ring-2 focus:ring-[#003E83]/30 w-56"
                  />
                </div>

                <div className="relative">
                  <select
                    value={riskFilter}
                    onChange={(e) => setRiskFilter(e.target.value)}
                    className="appearance-none pl-3 pr-7 py-1.5 text-xs font-medium rounded-md border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] bg-slate-50 dark:bg-zinc-900 text-slate-700 dark:text-zinc-200 cursor-pointer"
                  >
                    <option value="all">{t('security.riskFilterAll', 'All Risk Levels')}</option>
                    <option value="old_browser">{t('security.riskFilterOldBrowser', 'Old / Bot Browsers')}</option>
                    <option value="critical">{t('security.riskFilterCritical', 'Critical (≥6 Failed)')}</option>
                    <option value="blocked">{t('security.riskFilterBlocked', 'Blocked IPs')}</option>
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-2 top-1/2 -translate-y-1/2" />
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50/80 dark:bg-zinc-900/60 border-b border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] text-slate-500 dark:text-zinc-400 uppercase text-[11px]">
                    <th className="py-3 px-4 font-semibold">#</th>
                    <th className="py-3 px-4 font-semibold">{t('security.thSourceIP', 'Source IP')}</th>
                    <th className="py-3 px-4 font-semibold">{t('security.thCountry', 'Country')}</th>
                    <th className="py-3 px-4 font-semibold">{t('security.thTargetAccount', 'Target Account(s)')}</th>
                    <th className="py-3 px-4 font-semibold">{t('security.thBrowserVersion', 'Browser & Version')}</th>
                    <th className="py-3 px-4 font-semibold text-right">{t('security.thAttempts', 'Failed / Total')}</th>
                    <th className="py-3 px-4 font-semibold">{t('security.thRiskStatus', 'Risk & Status')}</th>
                    <th className="py-3 px-4 font-semibold text-right">{t('security.thActions', 'Actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/80">
                  {filteredAttackers.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-slate-400">
                        {t('security.noSummaryRecords', 'No matching security traffic records found.')}
                      </td>
                    </tr>
                  ) : (
                    filteredAttackers.map((item, idx) => (
                      <tr key={`${item.ip_address}-${idx}`} className="hover:bg-slate-50/70 dark:hover:bg-zinc-900/40">
                        <td className="py-3 px-4 text-slate-400 font-medium">{idx + 1}</td>
                        <td className="py-3 px-4 font-mono font-bold text-slate-900 dark:text-white whitespace-nowrap">
                          {item.ip_address}
                        </td>
                        <td className="py-3 px-4 text-slate-700 dark:text-zinc-300 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5">
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-[10px] font-mono font-bold text-slate-500 dark:text-zinc-400">
                              {item.country_code || 'UN'}
                            </span>
                            <span>{item.country}</span>
                          </span>
                        </td>
                        <td className="py-3 px-4 text-slate-700 dark:text-zinc-300 max-w-[220px] truncate" title={(item.target_emails || []).join(', ')}>
                          {item.primary_email}
                          {item.target_emails?.length > 1 && (
                            <span className="ml-1 text-[10px] text-slate-400">
                              (+{item.target_emails.length - 1})
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <span className="font-medium text-slate-800 dark:text-zinc-200">
                              {item.browser_label}
                            </span>
                            {(item.is_outdated_browser || item.is_bot) && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300">
                                {item.is_bot ? t('security.tagBotScript', 'Bot/Script') : t('security.tagOldVersion', 'Old Version')}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <span className="font-bold text-rose-600 dark:text-rose-400">{item.failed_attempts}</span>
                          <span className="text-slate-400"> / {item.total_attempts}</span>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          {item.is_blocked ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-red-600 text-white">
                              <Ban className="w-3 h-3" />
                              {t('security.badgeBlocked', 'Blocked')}
                            </span>
                          ) : item.risk_level === 'Critical' ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300">
                              <ShieldAlert className="w-3 h-3" />
                              {t('security.riskCritical', 'Critical')}
                            </span>
                          ) : item.risk_level === 'Medium' ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300">
                              <AlertTriangle className="w-3 h-3" />
                              {t('security.riskMedium', 'Medium')}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400">
                              <CheckCircle2 className="w-3 h-3" />
                              {t('security.riskLow', 'Low')}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          {item.ip_address && item.ip_address !== 'Unknown' && (
                            <button
                              type="button"
                              onClick={() => handleToggleBlockIp(item)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-semibold transition-colors cursor-pointer ${
                                item.is_blocked
                                  ? 'border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100'
                                  : 'border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 hover:bg-red-100'
                              }`}
                            >
                              {item.is_blocked ? (
                                <>
                                  <ShieldCheck className="w-3.5 h-3.5" />
                                  <span>{t('security.btnUnblockIp', 'Unblock IP')}</span>
                                </>
                              ) : (
                                <>
                                  <Ban className="w-3.5 h-3.5" />
                                  <span>{t('security.btnBlockIp', 'Block IP')}</span>
                                </>
                              )}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
