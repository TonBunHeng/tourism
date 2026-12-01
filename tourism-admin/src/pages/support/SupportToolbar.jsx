import { ChevronDown } from 'lucide-react';
import { useLanguage } from '../../i18n';
import SearchInput from '../../components/common/SearchInput';
import { SECTION_TITLES, SECTION_TITLE_KEYS } from './supportConstants';

const selectClass =
  'appearance-none w-full sm:w-auto pl-4 pr-9 py-2 border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-input)] focus:border-transparent bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] text-sm cursor-pointer shadow-xs font-medium';

export default function SupportToolbar({
  activeTab,
  onTabChange,
  statusFilter,
  onStatusChange,
  totalRecords,
  summary = {},
}) {
  const { t } = useLanguage();

  const sectionTitle = SECTION_TITLE_KEYS[activeTab]
    ? t(SECTION_TITLE_KEYS[activeTab], SECTION_TITLES[activeTab])
    : t('support.pageTitle', 'Help Center & Support');

  const countLabel =
    activeTab === 'inquiries'
      ? totalRecords === 1
        ? t('support.inquirySingular', 'inquiry')
        : t('support.inquiryPlural', 'inquiries')
      : totalRecords === 1
        ? t('support.itemSingular', 'item')
        : t('support.itemPlural', 'items');

  return (
    <div className="px-4 md:px-6 py-4 border-b border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)]">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <h2 className="text-lg md:text-xl font-bold text-[var(--color-text-primary-light)] dark:text-[var(--color-white)]">
            {sectionTitle}
          </h2>
          <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-blue-50 text-[#003E83] dark:bg-blue-950/50 dark:text-blue-400 border border-blue-100 dark:border-blue-900/40">
            {totalRecords} {countLabel}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3 self-start sm:self-auto w-full sm:w-auto">
          <SearchInput
            debounceMs={300}
            placeholder={t('support.searchPlaceholder', 'Search support items or tickets...')}
          />

          <div className="relative">
            <select
              value={activeTab}
              onChange={(e) => onTabChange(e.target.value)}
              className={selectClass}
            >
              <option value="all">{t('support.tabAll', 'All Content')}</option>
              <option value="about">
                {t('support.tabAbout', 'About Support ({count})', { count: summary.about_count || 0 })}
              </option>
              <option value="faq">
                {t('support.tabFaq', 'FAQs ({count})', { count: summary.faqs_count || 0 })}
              </option>
              <option value="hotline">
                {t('support.tabHotline', 'Emergency Hotlines ({count})', { count: summary.hotlines_count || 0 })}
              </option>
              <option value="inquiries">
                {t('support.tabInquiries', 'Traveler Inquiries ({count})', { count: summary.total_inquiries_count || 0 })}
              </option>
            </select>
            <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--color-text-muted-light)] dark:text-[var(--color-text-secondary-dark)] pointer-events-none" />
          </div>

          <div className="relative">
            <select
              value={statusFilter}
              onChange={(e) => onStatusChange(e.target.value)}
              className={selectClass}
            >
              {activeTab === 'inquiries' ? (
                <>
                  <option value="All">{t('support.filterAllStatuses', 'All Statuses')}</option>
                  <option value="open">{t('support.inquiryStatusOpen', 'Open')}</option>
                  <option value="in_progress">{t('support.inquiryStatusInProgress', 'In Progress')}</option>
                  <option value="resolved">{t('support.inquiryStatusResolved', 'Resolved')}</option>
                  <option value="closed">{t('support.inquiryStatusClosed', 'Closed')}</option>
                </>
              ) : (
                <>
                  <option value="All">{t('support.filterAllStatuses', 'All Statuses')}</option>
                  <option value="Active">{t('support.filterActiveOnly', 'Active Only')}</option>
                  <option value="Inactive">{t('support.filterInactiveOnly', 'Inactive Only')}</option>
                </>
              )}
            </select>
            <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--color-text-muted-light)] dark:text-[var(--color-text-secondary-dark)] pointer-events-none" />
          </div>
        </div>
      </div>
    </div>
  );
}
