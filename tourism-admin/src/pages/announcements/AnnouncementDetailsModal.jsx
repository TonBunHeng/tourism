import { useEffect } from 'react';
import { X, Clock, Users, Mail, Link2, Undo2, XCircle, UserCircle, AlertCircle } from 'lucide-react';
import { useLanguage } from '../../i18n';
import {
  CATEGORY_OPTIONS,
  STATUS_OPTIONS,
  getAnnouncementStatusColor,
  getAnnouncementCategoryColor,
  getOptionLabel,
  getAudienceLabel,
  formatAnnouncementDate,
} from './announcementOptions';

const TILE = 'bg-[var(--color-surface-hover-light)] dark:bg-[var(--color-surface-hover-dark)]/50 p-3.5 rounded-md border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)]';
const TILE_LABEL = 'text-xs font-semibold uppercase tracking-wider text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)]';
const TILE_VALUE = 'text-sm font-medium text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] mt-1 flex items-center gap-1.5';
const TILE_ICON = 'w-3.5 h-3.5 text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] shrink-0';

export default function AnnouncementDetailsModal({ announcement, onClose, onCancel, onRecall }) {
  const { t } = useLanguage();

  useEffect(() => {
    if (!announcement) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = 'unset';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [announcement, onClose]);

  if (!announcement) return null;
  const a = announcement;

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-alert-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="bg-[var(--color-white)] dark:bg-[var(--color-bg-dark-modal)] text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] rounded-md max-w-lg w-full shadow-2xl border border-gray-200 dark:border-zinc-800 overflow-hidden animate-alert-popup flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 dark:border-zinc-800 shrink-0">
          <div>
            <h3 className="text-base font-bold text-gray-900 dark:text-zinc-100">
              {t('announcements.detailsTitle', 'Announcement Details')}
            </h3>
            <p className="text-xs text-gray-500 dark:text-zinc-400">
              {t('announcements.idLabel', { id: a.id })}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-gray-400 hover:text-gray-600 dark:hover:text-zinc-200 hover:bg-gray-100 dark:hover:bg-zinc-800 rounded-md transition-all active:scale-90 cursor-pointer"
            aria-label={t('common.close', 'Close')}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
          <div>
            <span className={TILE_LABEL}>{t('announcements.fieldTitle', 'Title')}</span>
            <p className="text-base font-semibold text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] mt-1">{a.title}</p>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className={TILE}>
              <span className={TILE_LABEL}>{t('announcements.fieldCategory', 'Category')}</span>
              <p className="mt-1.5">
                <span className={`text-xs font-semibold px-2 py-0.5 rounded-md border ${getAnnouncementCategoryColor(a.category)}`}>
                  {getOptionLabel(CATEGORY_OPTIONS, a.category, t)}
                </span>
              </p>
            </div>
            <div className={TILE}>
              <span className={TILE_LABEL}>{t('announcements.thStatus', 'Status')}</span>
              <p className="mt-1.5">
                <span className={`text-xs font-semibold px-2 py-0.5 rounded-md border ${getAnnouncementStatusColor(a.status)}`}>
                  {getOptionLabel(STATUS_OPTIONS, a.status, t)}
                </span>
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className={TILE}>
              <span className={TILE_LABEL}>{t('announcements.fieldAudience', 'Audience')}</span>
              <p className={TILE_VALUE}>
                <Users className={TILE_ICON} />
                <span className="truncate">{getAudienceLabel(a, t)}</span>
              </p>
            </div>
            <div className={TILE}>
              <span className={TILE_LABEL}>
                {a.status === 'sent' ? t('announcements.labelSentAt', 'Sent at') : t('announcements.labelScheduledFor', 'Scheduled for')}
              </span>
              <p className={`${TILE_VALUE} font-mono text-xs`}>
                <Clock className={TILE_ICON} />
                {formatAnnouncementDate(a.status === 'sent' ? a.sent_at : a.scheduled_at)}
              </p>
            </div>
          </div>

          {a.status === 'sent' && (
            <div className="grid grid-cols-2 gap-4">
              <div className={TILE}>
                <span className={TILE_LABEL}>{t('announcements.thRecipients', 'Recipients')}</span>
                <p className={TILE_VALUE}>
                  <Users className={TILE_ICON} />
                  {t('announcements.recipients', { count: Number(a.recipients_count || 0).toLocaleString() })}
                </p>
                {a.skipped_count > 0 && (
                  <p className="text-[11px] text-[var(--color-text-muted-light)] dark:text-[var(--color-text-secondary-dark)] mt-1">
                    {t('announcements.skipped', { count: a.skipped_count })}
                  </p>
                )}
              </div>
              <div className={TILE}>
                <span className={TILE_LABEL}>{t('announcements.labelEmail', 'Email copy')}</span>
                <p className={TILE_VALUE}>
                  <Mail className={TILE_ICON} />
                  {a.send_email ? t('announcements.emailed', { count: a.emailed_count }) : t('announcements.emailOff', 'Not sent')}
                </p>
              </div>
            </div>
          )}

          <div className={TILE}>
            <span className={TILE_LABEL}>{t('announcements.fieldMessage', 'Message')}</span>
            <p className="text-sm text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mt-1 whitespace-pre-line break-words">
              {a.message}
            </p>
          </div>

          {a.link && (
            <div className={TILE}>
              <span className={TILE_LABEL}>{t('announcements.labelLink', 'Link')}</span>
              <p className="text-sm text-[var(--color-info-text)] dark:text-[var(--color-info-dark-text)] mt-1 flex items-start gap-1.5 break-all">
                <Link2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{a.link}</span>
              </p>
            </div>
          )}

          {a.status === 'failed' && a.failure_reason && (
            <div className="p-3 rounded-md bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 flex items-start gap-2 text-xs text-red-700 dark:text-red-400 font-medium">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{a.failure_reason}</span>
            </div>
          )}

          {a.created_by?.name && (
            <p className="text-xs text-[var(--color-text-muted-light)] dark:text-[var(--color-text-secondary-dark)] flex items-center gap-1.5">
              <UserCircle className="w-4 h-4" />
              {t('announcements.createdByOn', { name: a.created_by.name, date: formatAnnouncementDate(a.created_at) })}
            </p>
          )}
        </div>

        {(a.status === 'scheduled' || a.status === 'sent') && (
          <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] bg-[var(--color-white)] dark:bg-[var(--color-bg-dark-modal)]">
            {a.status === 'scheduled' ? (
              <button
                type="button"
                onClick={() => onCancel?.(a)}
                className="py-2 px-4 rounded-md border border-[var(--color-warning-border)] dark:border-[var(--color-warning-dark-border)] text-[var(--color-warning-text)] dark:text-[var(--color-warning-dark-text)] hover:bg-[var(--color-warning-bg)] dark:hover:bg-[var(--color-warning-dark-bg)] font-medium text-xs sm:text-sm transition-colors flex items-center gap-2 cursor-pointer"
              >
                <XCircle className="w-4 h-4" />
                {t('announcements.confirmCancelBtn', 'Cancel Announcement')}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onRecall?.(a)}
                className="py-2 px-4 rounded-md border border-[var(--color-danger-border)] dark:border-[var(--color-danger-dark-border)] text-[var(--color-danger-text)] dark:text-[var(--color-danger-dark-text)] hover:bg-[var(--color-danger-bg)] dark:hover:bg-[var(--color-danger-dark-bg)] font-medium text-xs sm:text-sm transition-colors flex items-center gap-2 cursor-pointer"
              >
                <Undo2 className="w-4 h-4" />
                {t('announcements.recallBtn', 'Recall from Inboxes')}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
