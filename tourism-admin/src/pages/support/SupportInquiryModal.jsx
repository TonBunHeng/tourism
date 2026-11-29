import { useEffect } from 'react';
import { ChevronDown, Mail, Phone, Clock, X } from 'lucide-react';
import { useLanguage } from '../../i18n';

export default function SupportInquiryModal({
  inquiry,
  formData,
  onChange,
  onClose,
  onSubmit,
  isSaving = false,
}) {
  const { t } = useLanguage();

  useEffect(() => {
    if (!inquiry) return undefined;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = 'unset';
      window.removeEventListener('keydown', onKey);
    };
  }, [inquiry, onClose]);

  if (!inquiry) return null;

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-alert-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] rounded-md max-w-xl w-full shadow-2xl border border-[var(--color-border-subtle-light)] dark:border-[var(--color-modal-border)] overflow-hidden animate-alert-popup flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-[var(--color-border-subtle-light)] dark:border-[var(--color-modal-border)] bg-[var(--color-surface-hover-light)]/50 dark:bg-[var(--color-surface-hover-dark)]/30 flex items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-mono font-bold text-[#003E83] dark:text-blue-400">
              {inquiry.ticket_code}
            </div>
            <h3 className="text-base font-bold">
              {inquiry.subject || t('support.defaultInquirySubject', 'Tourist Support Inquiry')}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200 cursor-pointer"
            aria-label={t('support.closeInquiryAria', 'Close inquiry modal')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={onSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
          <div className="p-6 space-y-4 overflow-y-auto flex-1 text-sm">
            <div className="p-4 rounded-md bg-slate-50 dark:bg-zinc-900/60 border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] space-y-2 text-xs">
              <div className="font-bold text-sm">{inquiry.name}</div>
              <div className="flex flex-wrap items-center gap-4 text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)]">
                <span className="inline-flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5" />
                  {inquiry.email}
                </span>
                {inquiry.phone && (
                  <span className="inline-flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5" />
                    {inquiry.phone}
                  </span>
                )}
                {inquiry.created_at && (
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" />
                    {String(inquiry.created_at).slice(0, 16).replace('T', ' ')}
                  </span>
                )}
              </div>
              <p className="pt-2 border-t border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] text-sm whitespace-pre-wrap leading-relaxed">
                {inquiry.message}
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mb-1.5">
                {t('support.labelResolutionStatus', 'Resolution Status')}
              </label>
              <div className="relative">
                <select
                  value={formData.status}
                  onChange={(e) => onChange({ ...formData, status: e.target.value })}
                  className="appearance-none w-full pl-3 pr-9 py-2.5 leading-5 text-sm rounded-md border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] bg-[var(--color-bg-light)] dark:bg-[var(--color-input-dark-bg)] focus:outline-none focus:ring-2 focus:ring-[var(--color-input)] cursor-pointer"
                >
                  <option value="open">{t('support.inquiryStatusOpen', 'Open')}</option>
                  <option value="in_progress">{t('support.inquiryStatusInProgress', 'In Progress')}</option>
                  <option value="resolved">{t('support.inquiryStatusResolved', 'Resolved')}</option>
                  <option value="closed">{t('support.inquiryStatusClosed', 'Closed')}</option>
                </select>
                <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--color-text-muted-light)] dark:text-[var(--color-text-secondary-dark)] pointer-events-none" />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mb-1.5">
                {t('support.labelAdminNotes', 'Admin Notes')}
              </label>
              <textarea
                rows={3}
                value={formData.admin_notes}
                onChange={(e) => onChange({ ...formData, admin_notes: e.target.value })}
                placeholder={t('support.placeholderAdminNotes', 'Internal response or follow-up summary...')}
                className="w-full px-3 py-2.5 leading-5 text-sm rounded-md border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] bg-[var(--color-bg-light)] dark:bg-[var(--color-input-dark-bg)] focus:outline-none focus:ring-2 focus:ring-[var(--color-input)]"
              />
            </div>
          </div>

          <div className="px-6 py-4 border-t border-[var(--color-border-subtle-light)] dark:border-[var(--color-modal-border)] flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs sm:text-sm font-medium rounded-md border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] cursor-pointer"
            >
              {t('support.btnClose', 'Close')}
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-4 py-2 text-xs sm:text-sm font-semibold rounded-md bg-[#003E83] hover:bg-[#002e62] disabled:opacity-50 text-white cursor-pointer"
            >
              {isSaving
                ? t('support.btnUpdating', 'Updating...')
                : t('support.btnSaveInquiryStatus', 'Save Inquiry Status')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
