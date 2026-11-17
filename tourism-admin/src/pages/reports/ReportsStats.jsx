import { Database, CheckCircle, Star, Download, DollarSign, ArrowUpRight, CreditCard, TrendingUp, CalendarCheck } from 'lucide-react';
import { useLanguage } from '../../i18n';

export default function ReportsStats({
  totalCount = 0,
  activeCount = 0,
  avgRating = '0.0',
  totalExports = 0,
  activeTab = 'all',
  data = []
}) {
  const { t } = useLanguage();

  const verifiedRate = totalCount > 0 ? Math.round((Number(activeCount) / Number(totalCount)) * 100) : 0;

  let stats = [];

  if (activeTab === 'payments') {
    const totalAmount = data.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
    const paidAmount = data
      .filter(item => ['paid', 'active', 'completed', 'confirmed'].includes(String(item.rawStatus || item.status || '').toLowerCase()))
      .reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
    const avgAmount = data.length > 0 ? (totalAmount / data.length).toFixed(2) : '0.00';

    stats = [
      {
        label: t('reports.statGrossVolume', 'Gross Payment Volume'),
        value: `$${totalAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        subtext: t('reports.subtextGrossVolume', { count: totalCount }, `From ${totalCount} transactions`),
        icon: DollarSign,
        color: 'text-[var(--color-success-text)] dark:text-[var(--color-success-dark-text)]',
        bg: 'bg-[var(--color-success-bg)] dark:bg-[var(--color-success-dark-bg)]'
      },
      {
        label: t('reports.statSettledRevenue', 'Settled Platform Revenue'),
        value: `$${paidAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        subtext: t('reports.subtextSettledRevenue', { rate: verifiedRate }, `${verifiedRate}% clearance rate`),
        icon: CheckCircle,
        color: 'text-[var(--color-info-text)] dark:text-[var(--color-info-dark-text)]',
        bg: 'bg-[var(--color-info-bg)] dark:bg-[var(--color-info-dark-bg)]'
      },
      {
        label: t('reports.statAveragePayment', 'Average Ticket Size'),
        value: `$${avgAmount}`,
        subtext: t('reports.subtextAveragePayment', 'Average payment per tourist order'),
        icon: CreditCard,
        color: 'text-[var(--color-warning-text)] dark:text-[var(--color-warning-dark-text)]',
        bg: 'bg-[var(--color-warning-bg)] dark:bg-[var(--color-warning-dark-bg)]'
      },
      {
        label: t('reports.statTotalDownloads', 'Total Downloads'),
        value: (Number(totalExports) || 0).toLocaleString(),
        subtext: t('reports.subtextTotalDownloads', 'CSV / PDF exports generated'),
        icon: Download,
        color: 'text-[var(--color-purple-badge-text)] dark:text-[var(--color-purple-badge-dark-text)]',
        bg: 'bg-[var(--color-purple-badge-bg)] dark:bg-[var(--color-purple-badge-dark-bg)]'
      }
    ];
  } else if (activeTab === 'payouts') {
    const totalAmount = data.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
    const completedAmount = data
      .filter(item => ['completed', 'approved', 'active'].includes(String(item.rawStatus || item.status || '').toLowerCase()))
      .reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
    const pendingCount = data.filter(item => String(item.rawStatus || item.status || '').toLowerCase() === 'pending').length;

    stats = [
      {
        label: t('reports.statTotalPayouts', 'Total Settlement Capital'),
        value: `$${totalAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        subtext: t('reports.subtextTotalPayouts', { count: totalCount }, `${totalCount} requests submitted`),
        icon: DollarSign,
        color: 'text-indigo-600 dark:text-indigo-400',
        bg: 'bg-indigo-50 dark:bg-indigo-950/50'
      },
      {
        label: t('reports.statDisbursedPayouts', 'Disbursed to Businesses'),
        value: `$${completedAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        subtext: t('reports.subtextDisbursedPayouts', { rate: verifiedRate }, `${verifiedRate}% approved & transferred`),
        icon: CheckCircle,
        color: 'text-[var(--color-success-text)] dark:text-[var(--color-success-dark-text)]',
        bg: 'bg-[var(--color-success-bg)] dark:bg-[var(--color-success-dark-bg)]'
      },
      {
        label: t('reports.statPendingPayouts', 'Pending Moderation'),
        value: pendingCount.toLocaleString(),
        subtext: t('reports.subtextPendingPayouts', 'Awaiting administrative sign-off'),
        icon: ArrowUpRight,
        color: 'text-[var(--color-warning-text)] dark:text-[var(--color-warning-dark-text)]',
        bg: 'bg-[var(--color-warning-bg)] dark:bg-[var(--color-warning-dark-bg)]'
      },
      {
        label: t('reports.statTotalDownloads', 'Total Downloads'),
        value: (Number(totalExports) || 0).toLocaleString(),
        subtext: t('reports.subtextTotalDownloads', 'CSV / PDF exports generated'),
        icon: Download,
        color: 'text-[var(--color-purple-badge-text)] dark:text-[var(--color-purple-badge-dark-text)]',
        bg: 'bg-[var(--color-purple-badge-bg)] dark:bg-[var(--color-purple-badge-dark-bg)]'
      }
    ];
  } else if (activeTab === 'bookings') {
    const totalBookingValue = data.reduce((sum, item) => sum + (Number(item.total_price) || 0), 0);

    stats = [
      {
        label: t('reports.statTotalBookings', 'Total Reservations'),
        value: (Number(totalCount) || 0).toLocaleString(),
        subtext: t('reports.subtextTotalBookings', 'Bookings across all service categories'),
        icon: CalendarCheck,
        color: 'text-[var(--color-info-text)] dark:text-[var(--color-info-dark-text)]',
        bg: 'bg-[var(--color-info-bg)] dark:bg-[var(--color-info-dark-bg)]'
      },
      {
        label: t('reports.statActiveVerified', 'Confirmed / Active'),
        value: (Number(activeCount) || 0).toLocaleString(),
        subtext: t('reports.subtextActiveVerified', { rate: verifiedRate }, `${verifiedRate}% confirmed fulfillment`),
        icon: CheckCircle,
        color: 'text-[var(--color-success-text)] dark:text-[var(--color-success-dark-text)]',
        bg: 'bg-[var(--color-success-bg)] dark:bg-[var(--color-success-dark-bg)]'
      },
      {
        label: t('reports.statGrossBookingValue', 'Gross Booking Value'),
        value: `$${totalBookingValue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        subtext: t('reports.subtextGrossBookingValue', 'Cumulative guest reservations'),
        icon: DollarSign,
        color: 'text-[var(--color-warning-text)] dark:text-[var(--color-warning-dark-text)]',
        bg: 'bg-[var(--color-warning-bg)] dark:bg-[var(--color-warning-dark-bg)]'
      },
      {
        label: t('reports.statTotalDownloads', 'Total Downloads'),
        value: (Number(totalExports) || 0).toLocaleString(),
        subtext: t('reports.subtextTotalDownloads', 'CSV / PDF exports generated'),
        icon: Download,
        color: 'text-[var(--color-purple-badge-text)] dark:text-[var(--color-purple-badge-dark-text)]',
        bg: 'bg-[var(--color-purple-badge-bg)] dark:bg-[var(--color-purple-badge-dark-bg)]'
      }
    ];
  } else {
    stats = [
      {
        label: t('reports.statTotalReportItems', 'Total Report Items'),
        value: (Number(totalCount) || 0).toLocaleString(),
        subtext: t('reports.subtextTotalReportItems', 'Aggregated dataset records'),
        icon: Database,
        color: 'text-[var(--color-info-text)] dark:text-[var(--color-info-dark-text)]',
        bg: 'bg-[var(--color-info-bg)] dark:bg-[var(--color-info-dark-bg)]'
      },
      {
        label: t('reports.statActiveVerified', 'Active / Verified'),
        value: (Number(activeCount) || 0).toLocaleString(),
        subtext: t('reports.subtextActiveVerified', { rate: verifiedRate }, `${verifiedRate}% verified data rate`),
        icon: CheckCircle,
        color: 'text-[var(--color-success-text)] dark:text-[var(--color-success-dark-text)]',
        bg: 'bg-[var(--color-success-bg)] dark:bg-[var(--color-success-dark-bg)]'
      },
      {
        label: t('reports.statAverageScore', 'Average Score'),
        value: avgRating ? `${avgRating} ★` : '4.9 ★',
        subtext: t('reports.subtextAverageScore', 'Composite data quality score'),
        icon: Star,
        color: 'text-[var(--color-warning-text)] dark:text-[var(--color-warning-dark-text)]',
        bg: 'bg-[var(--color-warning-bg)] dark:bg-[var(--color-warning-dark-bg)]'
      },
      {
        label: t('reports.statTotalDownloads', 'Total Downloads'),
        value: (Number(totalExports) || 0).toLocaleString(),
        subtext: t('reports.subtextTotalDownloads', 'CSV / PDF exports generated'),
        icon: Download,
        color: 'text-[var(--color-purple-badge-text)] dark:text-[var(--color-purple-badge-dark-text)]',
        bg: 'bg-[var(--color-purple-badge-bg)] dark:bg-[var(--color-purple-badge-dark-bg)]'
      }
    ];
  }

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6 sm:mb-8">
      {stats.map((stat, index) => {
        const IconComponent = stat.icon;
        return (
          <div
            key={index}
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
              <div className={`p-2 rounded-md shrink-0 ${stat.bg}`}>
                <IconComponent className={`w-4 h-4 md:w-5 md:h-5 ${stat.color}`} />
              </div>
            </div>
            <p className="text-[11px] text-[var(--color-text-muted-light)] dark:text-[var(--color-text-secondary-dark)] mt-2">
              {stat.subtext}
            </p>
          </div>
        );
      })}
    </div>
  );
}
