import { Download, BarChart3 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../../i18n';

export default function SecurityHeader({
  onOpenExport
}) {
  const { t } = useLanguage();

  return (
    <div className="mb-6 sm:mb-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] tracking-tight">
            {t('security.title', 'Security Alerts')}
          </h1>
          <p className="text-xs sm:text-sm text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mt-1">
            {t('security.subtitle', 'Monitor real-time authentication attacks, threshold violations, and backend security logs')}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
          <Link
            to="/security/analytics"
            className="flex items-center justify-center gap-1.5 px-4 py-2 text-xs md:text-sm font-medium rounded-md border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] bg-[var(--color-white)] dark:bg-zinc-900 text-[var(--color-text-primary-light)] dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 transition-colors shrink-0 cursor-pointer"
            title={t('security.titleAnalysis', 'View Security Traffic & Threat Analysis')}
          >
            <BarChart3 className="w-4 h-4 text-[#003E83] dark:text-blue-400 shrink-0" />
            <span>{t('security.btnAnalysis', 'Analysis')}</span>
          </Link>

          <button
            type="button"
            onClick={onOpenExport}
            className="flex items-center justify-center gap-1.5 px-4 py-2 text-xs md:text-sm font-medium rounded-md bg-[#003E83] hover:bg-[#002e62] text-white transition-colors shrink-0 cursor-pointer"
            title={t('security.titleDownloadReport', 'Download Security Audit Report')}
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>{t('security.btnDownloadReport', 'Download Data')}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
