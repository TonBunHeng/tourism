import { Eye, XCircle, Undo2, Clock, Users, Mail, Megaphone, Tag, Sparkles, AlertTriangle, Bell } from 'lucide-react';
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

const CATEGORY_ICONS = {
  General: Megaphone,
  Offers: Tag,
  Events: Sparkles,
  Safety: AlertTriangle,
  System: Bell,
};

const ICON_BTN = 'p-1.5 rounded-md transition-all active:scale-90 hover:scale-105 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed';
const VIEW_BTN = `${ICON_BTN} text-[var(--color-purple-badge-text)] dark:text-[var(--color-purple-badge-dark-text)] hover:bg-[var(--color-purple-badge-bg)] dark:hover:bg-[var(--color-purple-badge-dark-bg)]`;
const CANCEL_BTN = `${ICON_BTN} text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30`;
const RECALL_BTN = `${ICON_BTN} text-[var(--color-danger-text)] dark:text-[var(--color-danger-dark-text)] hover:bg-[var(--color-danger-bg)] dark:hover:bg-[var(--color-danger-dark-bg)]`;
const TH = 'py-3.5 text-xs font-medium text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] uppercase tracking-wider';

export default function AnnouncementsList({
  announcements = [],
  onView = () => {},
  onCancel = () => {},
  onRecall = () => {},
  busyId = null,
  startIndex = 0,
}) {
  const { t } = useLanguage();

  const categoryIcon = (category, size) => {
    const Icon = CATEGORY_ICONS[category] || Megaphone;
    return (
      <div className={`${size} rounded-md border flex items-center justify-center shrink-0 ${getAnnouncementCategoryColor(category)}`}>
        <Icon className={size === 'w-10 h-10' ? 'w-5 h-5' : 'w-4 h-4'} />
      </div>
    );
  };

  const statusBadge = (a, small = false) => (
    <span className={`inline-flex items-center gap-1 ${small ? 'px-2 py-0.5 text-[10px] font-bold' : 'px-2.5 py-0.5 text-xs font-semibold'} rounded-md border shrink-0 ${getAnnouncementStatusColor(a.status)}`}>
      {getOptionLabel(STATUS_OPTIONS, a.status, t)}
    </span>
  );

  const categoryBadge = (a) => (
    <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-md border ${getAnnouncementCategoryColor(a.category)}`}>
      {getOptionLabel(CATEGORY_OPTIONS, a.category, t)}
    </span>
  );

  const deliveryCell = (a) => {
    if (a.status !== 'sent') {
      return <span className="text-[var(--color-text-muted-light)] dark:text-[var(--color-text-secondary-dark)]">—</span>;
    }
    return (
      <div className="space-y-0.5">
        <div className="flex items-center gap-1">
          <Users className="w-3.5 h-3.5 text-[var(--color-text-muted-light)] shrink-0" />
          <span>{Number(a.recipients_count || 0).toLocaleString()}</span>
        </div>
        {a.send_email && (
          <div className="flex items-center gap-1 text-[11px] text-[var(--color-text-muted-light)] dark:text-[var(--color-text-secondary-dark)]">
            <Mail className="w-3 h-3 shrink-0" />
            <span>{t('announcements.emailed', { count: a.emailed_count })}</span>
          </div>
        )}
      </div>
    );
  };

  const whenValue = (a) => formatAnnouncementDate(a.status === 'sent' ? a.sent_at : a.scheduled_at);

  const actionButtons = (a) => (
    <>
      <button type="button" onClick={() => onView(a)} className={VIEW_BTN} title={t('announcements.tooltipView', 'View Details')}>
        <Eye className="w-4 h-4" />
      </button>
      {a.status === 'scheduled' && (
        <button type="button" onClick={() => onCancel(a)} disabled={busyId === a.id} className={CANCEL_BTN} title={t('announcements.tooltipCancel', 'Cancel scheduled send')}>
          <XCircle className="w-4 h-4" />
        </button>
      )}
      {a.status === 'sent' && (
        <button type="button" onClick={() => onRecall(a)} disabled={busyId === a.id} className={RECALL_BTN} title={t('announcements.tooltipRecall', 'Recall from inboxes')}>
          <Undo2 className="w-4 h-4" />
        </button>
      )}
    </>
  );

  const emptyState = (
    <>
      <Megaphone className="w-12 h-12 text-blue-500 mx-auto mb-2 opacity-80" />
      <h3 className="text-base font-semibold text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] mb-1">
        {t('announcements.noneFound', 'No announcements found')}
      </h3>
      <p className="text-xs text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)]">
        {t('announcements.tryAdjustingFilter', 'Try adjusting your search or filter criteria')}
      </p>
    </>
  );

  return (
    <>
      {/* Mobile Card List View */}
      <div className="sm:hidden divide-y divide-[var(--color-border-subtle-light)] dark:divide-[var(--color-border-dark)]">
        {announcements.length > 0 ? (
          announcements.map((a) => (
            <div
              key={a.id}
              onClick={() => onView(a)}
              className="p-4 hover:bg-[var(--color-surface-hover-light)] dark:hover:bg-[var(--color-surface-hover-dark)]/50 transition-colors cursor-pointer"
            >
              <div className="flex items-start gap-3">
                {categoryIcon(a.category, 'w-10 h-10')}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] truncate">{a.title}</p>
                    {statusBadge(a, true)}
                  </div>
                  <div className="flex items-center gap-2 mt-1 flex-wrap">
                    {categoryBadge(a)}
                    <span className="text-xs text-[var(--color-text-muted-light)] dark:text-[var(--color-text-secondary-dark)] flex items-center gap-1 font-mono">
                      <Clock className="w-3 h-3" />
                      {whenValue(a)}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mt-1 flex items-center gap-1 truncate">
                    <Users className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                    <span className="truncate">{getAudienceLabel(a, t)}</span>
                  </p>
                  <div
                    className="flex items-center justify-end gap-2 mt-3 pt-2 border-t border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)]"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {actionButtons(a)}
                  </div>
                </div>
              </div>
            </div>
          ))
        ) : (
          <div className="text-center py-12 px-4">{emptyState}</div>
        )}
      </div>

      {/* Desktop Responsive Table View */}
      <div className="hidden sm:block overflow-x-auto">
        <table className="w-full text-left divide-y divide-[var(--color-border-subtle-light)] dark:divide-[var(--color-border-dark)] table-auto">
          <thead className="bg-[var(--color-surface-hover-light)]/50 dark:bg-[var(--color-surface-hover-dark)]/50">
            <tr>
              <th className={`pl-4 pr-2 w-10 text-center ${TH}`}>{t('announcements.thIndex', '#')}</th>
              <th className={`px-4 ${TH}`}>{t('announcements.thAnnouncement', 'Announcement')}</th>
              <th className={`px-3 whitespace-nowrap w-48 ${TH}`}>{t('announcements.thAudience', 'Audience')}</th>
              <th className={`px-3 whitespace-nowrap w-28 ${TH}`}>{t('announcements.thRecipients', 'Recipients')}</th>
              <th className={`px-3 whitespace-nowrap w-44 ${TH}`}>{t('announcements.thWhen', 'When')}</th>
              <th className={`px-3 whitespace-nowrap w-28 ${TH}`}>{t('announcements.thStatus', 'Status')}</th>
              <th className={`pl-3 pr-4 text-right w-24 whitespace-nowrap ${TH}`}>{t('announcements.thActions', 'Actions')}</th>
            </tr>
          </thead>
          <tbody className="bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] divide-y divide-[var(--color-border-light)] dark:divide-[var(--color-border-dark)]">
            {announcements.length > 0 ? (
              announcements.map((a, index) => (
                <tr key={a.id} className="hover:bg-[var(--color-surface-hover-light)] dark:hover:bg-[var(--color-surface-hover-dark)]/50 transition-colors group">
                  <td className="pl-4 pr-2 py-3.5 whitespace-nowrap text-xs font-medium text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] font-mono text-center">
                    {startIndex + index + 1}
                  </td>

                  <td className="px-4 py-3.5">
                    <div className="flex items-center gap-3">
                      {categoryIcon(a.category, 'w-9 h-9')}
                      <div className="min-w-0 flex-1">
                        <p className="text-xs md:text-sm font-semibold text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] truncate max-w-md">
                          {a.title}
                        </p>
                        <div className="flex items-center gap-1.5 mt-0.5 min-w-0">
                          {categoryBadge(a)}
                          <span className="text-[11px] text-[var(--color-text-muted-light)] dark:text-[var(--color-text-secondary-dark)] truncate max-w-xs">
                            {a.message}
                          </span>
                        </div>
                      </div>
                    </div>
                  </td>

                  <td className="px-3 py-3.5 text-xs text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)]">
                    <div className="flex items-center gap-1 truncate max-w-[180px]">
                      <Users className="w-3.5 h-3.5 text-[var(--color-text-muted-light)] shrink-0" />
                      <span className="truncate">{getAudienceLabel(a, t)}</span>
                    </div>
                  </td>

                  <td className="px-3 py-3.5 whitespace-nowrap text-xs text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)]">
                    {deliveryCell(a)}
                  </td>

                  <td className="px-3 py-3.5 whitespace-nowrap text-xs text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)]">
                    <div className="flex items-center gap-1.5 font-mono">
                      <Clock className="w-3.5 h-3.5 text-[var(--color-text-muted-light)] shrink-0" />
                      <span>{whenValue(a)}</span>
                    </div>
                    {a.created_by?.name && (
                      <span className="text-[11px] text-[var(--color-text-muted-light)] dark:text-[var(--color-text-secondary-dark)] block mt-0.5">
                        {t('announcements.sentBy', { name: a.created_by.name })}
                      </span>
                    )}
                  </td>

                  <td className="px-3 py-3.5 whitespace-nowrap">{statusBadge(a)}</td>

                  <td className="pl-3 pr-4 py-3.5 whitespace-nowrap text-xs text-right">
                    <div className="flex items-center justify-end gap-1">{actionButtons(a)}</div>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan="7" className="text-center py-12 px-4">{emptyState}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
