import { useEffect, useState } from 'react';
import { CreditCard, CalendarCheck, Wallet, Trophy, Users, Star, Layers } from 'lucide-react';
import reportService from '../../../services/reportService';
import { Note } from './InsightKit';
import PaymentsReport from './PaymentsReport';
import BookingsReport from './BookingsReport';
import FinanceReport from './FinanceReport';
import RankingsReport from './RankingsReport';
import UsersReport from './UsersReport';
import ReviewsReport from './ReviewsReport';

const TABS = [
  { key: 'payments', icon: CreditCard, labelKey: 'reportInsights.tabPayments', fallback: 'Payments', Component: PaymentsReport },
  { key: 'bookings', icon: CalendarCheck, labelKey: 'reportInsights.tabBookings', fallback: 'Booking funnel', Component: BookingsReport },
  { key: 'finance', icon: Wallet, labelKey: 'reportInsights.tabFinance', fallback: 'Revenue & finance', Component: FinanceReport },
  { key: 'rankings', icon: Trophy, labelKey: 'reportInsights.tabRankings', fallback: 'Top rankings', Component: RankingsReport },
  { key: 'users', icon: Users, labelKey: 'reportInsights.tabUsers', fallback: 'Users', Component: UsersReport },
  { key: 'reviews', icon: Star, labelKey: 'reportInsights.tabReviews', fallback: 'Reviews', Component: ReviewsReport }
];

/**
 * Detailed reports under Reports Analytics. Each tab loads one section of
 * GET /reports/insights for the page's date range and filters.
 */
export default function ReportInsights({ params, ready, t }) {
  const [section, setSection] = useState('payments');
  const [cache, setCache] = useState({});
  const [lastKey, setLastKey] = useState({});
  const [errors, setErrors] = useState({});

  const key = `${section}|${JSON.stringify(params)}`;

  useEffect(() => {
    if (!ready) return undefined;
    let cancelled = false;
    reportService.getInsights({ ...params, section })
      .then((res) => {
        if (cancelled || !res?.success || !res?.data) return;
        setCache((c) => ({ ...c, [key]: res.data }));
        setLastKey((l) => ({ ...l, [section]: key }));
        setErrors((e) => ({ ...e, [key]: null }));
      })
      .catch((e) => {
        if (cancelled) return;
        console.warn('Could not load report section:', e);
        setErrors((er) => ({ ...er, [key]: t('reportInsights.loadError', 'Could not load this report. Please try again.') }));
      });
    return () => { cancelled = true; };
  }, [key, params, section, ready, t]);

  // While a new range or filter loads, keep the last result of this tab on screen, dimmed.
  const fresh = cache[key];
  const shown = fresh ?? cache[lastKey[section]] ?? null;
  const stale = !fresh;
  const tab = TABS.find((x) => x.key === section);
  const Section = tab.Component;

  return (
    <div className="mb-6 sm:mb-8">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2 mb-3">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#003E83] dark:text-blue-400" />
            {t('reportInsights.title', 'Detailed reports')}
          </h2>
          <p className="text-xs text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mt-0.5">
            {t('reportInsights.subtitle', 'Follow the date range and the province, business, category and booking-type filters above. The dataset and status filters do not apply here.')}
          </p>
        </div>
      </div>

      <div role="tablist" aria-label={t('reportInsights.title', 'Detailed reports')} className="flex gap-1 overflow-x-auto mb-4 border-b border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)]">
        {TABS.map(({ key: tabKey, icon: Icon, labelKey, fallback }) => {
          const active = tabKey === section;
          return (
            <button
              key={tabKey}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSection(tabKey)}
              className={`flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-medium whitespace-nowrap border-b-2 -mb-px cursor-pointer transition-colors ${
                active
                  ? 'border-[#003E83] dark:border-blue-400 text-[#003E83] dark:text-blue-400'
                  : 'border-transparent text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] hover:text-[var(--color-text-primary-light)] dark:hover:text-[var(--color-white)]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              {t(labelKey, fallback)}
            </button>
          );
        })}
      </div>

      <div role="tabpanel" className={`transition-opacity duration-200 ${stale && shown ? 'opacity-60' : ''}`}>
        {errors[key] && (
          <div className="mb-4">
            <Note tone="warning">{errors[key]}</Note>
          </div>
        )}
        {!shown && !errors[key] && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4" aria-busy="true">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-[104px] rounded-md bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] animate-pulse" />
            ))}
          </div>
        )}
        {shown && shown.available === false && (
          <Note>{t('reportInsights.sectionUnavailable', 'This report cannot be narrowed by the chosen filters. Clear the business or booking-type filter to see it.')}</Note>
        )}
        {shown && shown.available !== false && <Section data={shown} t={t} />}
      </div>
    </div>
  );
}
