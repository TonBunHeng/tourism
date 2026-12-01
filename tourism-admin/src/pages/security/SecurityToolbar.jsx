import { ChevronDown } from 'lucide-react';
import { useLanguage } from '../../i18n';
import SearchInput from '../../components/common/SearchInput';

export default function SecurityToolbar({
  statusFilter = 'all',
  onStatusFilterChange = () => {},
  totalResults
}) {
  const { t } = useLanguage();

  const statusOptions = [
    { value: 'all', label: t('security.filterAllStatus', 'All Status') },
    { value: 'unread', label: t('security.filterUnreadOnly', 'Unread Only') },
    { value: 'read', label: t('security.filterReadAcknowledged', 'Read / Acknowledged') },
    { value: 'blocked', label: t('security.filterBlockedIpsOnly', 'Blocked IPs Only') },
  ];

  return (
    <div className="px-4 md:px-6 py-4 border-b border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)]">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <h2 className="text-lg md:text-xl font-bold text-[var(--color-text-primary-light)] dark:text-[var(--color-white)]">
            {t('security.allIncidents', 'All Incidents')}
          </h2>
          {totalResults !== undefined && (
            <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-blue-50 text-[#003E83] dark:bg-blue-950/50 dark:text-blue-400 border border-blue-100 dark:border-blue-900/40">
              {totalResults === 1 
                ? t('security.pillCountSingle', '1 alert') 
                : t('security.pillCount', '{count} alerts', { count: totalResults })}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 self-start sm:self-auto w-full sm:w-auto">
          {/* Search Bar */}
          <SearchInput
            placeholder={t('security.searchPlaceholder', 'Search security incidents...')}
          />

          {/* Status Filter */}
          <div className="relative">
            <select
              value={statusFilter}
              onChange={(e) => onStatusFilterChange(e.target.value)}
              className="appearance-none w-full sm:w-auto pl-4 pr-9 py-2 border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-input)] focus:border-transparent bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] text-sm cursor-pointer shadow-xs font-medium"
            >
              {statusOptions.map(opt => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--color-text-muted-light)] dark:text-[var(--color-text-secondary-dark)] pointer-events-none" />
          </div>
        </div>
      </div>
    </div>
  );
}
