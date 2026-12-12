import { Download, FileSpreadsheet, FileDown, BarChart2, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../../i18n';
import DateRangeFilter from './DateRangeFilter';

export default function ReportsHeader({
  dateRange,
  setDateRange,
  onResetFilter,
  onExportPDF,
  onExportExcel
}) {
  const { t } = useLanguage();
  // Shared class so Submit / Reset / PDF / Excel are consistent in size
  const actionBtnClass =
    'flex items-center justify-center gap-1.5 md:gap-2 px-3.5 sm:px-4 py-2 text-xs md:text-sm font-medium rounded-md transition-colors cursor-pointer disabled:opacity-50 shrink-0';

  return (
    <div className="mb-6 md:mb-8">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] tracking-tight">
            {t('reports.title', 'Reports')}
          </h1>
          <p className="text-xs sm:text-sm text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mt-1">
            {t('reports.subtitle', 'Export comprehensive tourism data, user engagement metrics')}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3 w-full md:w-auto">
          {/* Reports Analytics Button */}
          <Link
            to="/reports/analytics"
            className="flex items-center justify-center gap-1.5 md:gap-2 px-4 py-2 text-xs md:text-sm font-medium rounded-md bg-[#003E83] hover:bg-[#002e62] text-white transition-colors shrink-0 cursor-pointer shadow-xs"
          >
            <BarChart2 className="w-4 h-4 shrink-0" />
            <span>{t('reports.btnAnalytics', 'Analytics')}</span>
          </Link>

          {/* Export Center: complete server-side exports, templates and history */}
          <Link
            to="/reports/exports"
            title={t('reports.btnExportCenterHint', 'Complete exports, templates and report history')}
            className="flex items-center justify-center gap-1.5 md:gap-2 px-4 py-2 text-xs md:text-sm font-medium rounded-md border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] hover:bg-[var(--color-surface-hover-light)] dark:hover:bg-[var(--color-surface-hover-dark)] transition-colors shrink-0 cursor-pointer shadow-xs"
          >
            <FileDown className="w-4 h-4 shrink-0" />
            <span>{t('reports.btnExportCenter', 'Export Center')}</span>
          </Link>

          {/* Date Range Filter */}
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <DateRangeFilter value={dateRange} onChange={setDateRange} className="w-full sm:w-auto" />
            {dateRange.preset !== 'all' && (
              <button
                type="button"
                onClick={onResetFilter}
                className="p-2 rounded-md text-gray-400 hover:text-red-500 hover:bg-gray-100 dark:hover:bg-gray-800 cursor-pointer shrink-0"
                title={t('reports.clearDate', 'Clear Date')}
                aria-label={t('reports.clearDate', 'Clear Date')}
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Export PDF & Excel Row */}
          <div className="flex items-center gap-2 w-full sm:w-auto">
            {/* Export PDF */}
            <button
              onClick={onExportPDF}
              className={`${actionBtnClass} border border-transparent bg-red-600 hover:bg-red-700 text-white shadow-sm flex-1 sm:flex-initial`}
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>{t('reports.btnPDF', 'PDF')}</span>
            </button>

            {/* Export Excel */}
            <button
              onClick={onExportExcel}
              className={`${actionBtnClass} border border-transparent bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm flex-1 sm:flex-initial`}
            >
              <FileSpreadsheet className="w-4 h-4 shrink-0" />
              <span>{t('reports.btnExcel', 'Excel')}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
