import { ChevronDown } from 'lucide-react';
import { useLanguage } from '../../i18n';
import SearchInput from '../../components/common/SearchInput';
import { CATEGORY_OPTIONS, STATUS_OPTIONS } from './announcementOptions';

const SELECT_CLASS = 'appearance-none w-full sm:w-auto pl-4 pr-9 py-2 border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-input)] focus:border-transparent bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] text-sm cursor-pointer shadow-xs font-medium';
const CHEVRON_CLASS = 'absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--color-text-muted-light)] dark:text-[var(--color-text-secondary-dark)] pointer-events-none';

export default function AnnouncementsToolbar({
  selectedCategory = 'all',
  onCategoryChange = () => {},
  selectedStatus = 'all',
  onStatusChange = () => {},
  totalCount,
}) {
  const { t } = useLanguage();

  return (
    <div className="px-4 md:px-6 py-4 border-b border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)]">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <h2 className="text-lg md:text-xl font-bold text-[var(--color-text-primary-light)] dark:text-[var(--color-white)]">
            {t('announcements.sectionTitle', 'Announcement History')}
          </h2>
          {totalCount !== undefined && (
            <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-blue-50 text-[#003E83] dark:bg-blue-950/50 dark:text-blue-400 border border-blue-100 dark:border-blue-900/40">
              {totalCount === 1
                ? t('announcements.pillCountSingle', '1 announcement')
                : t('announcements.pillCount', { count: totalCount })}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 self-start sm:self-auto w-full sm:w-auto">
          <SearchInput
            debounceMs={300}
            placeholder={t('announcements.searchPlaceholder', 'Search announcements...')}
          />

          <div className="relative">
            <select value={selectedCategory} onChange={(e) => onCategoryChange(e.target.value)} className={SELECT_CLASS}>
              <option value="all">{t('announcements.allCategories', 'All Categories')}</option>
              {CATEGORY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>{t(opt.key)}</option>
              ))}
            </select>
            <ChevronDown className={CHEVRON_CLASS} />
          </div>

          <div className="relative">
            <select value={selectedStatus} onChange={(e) => onStatusChange(e.target.value)} className={SELECT_CLASS}>
              <option value="all">{t('announcements.allStatus', 'All Status')}</option>
              {STATUS_OPTIONS.filter((opt) => opt.value !== 'sending').map((opt) => (
                <option key={opt.value} value={opt.value}>{t(opt.key)}</option>
              ))}
            </select>
            <ChevronDown className={CHEVRON_CLASS} />
          </div>
        </div>
      </div>
    </div>
  );
}
