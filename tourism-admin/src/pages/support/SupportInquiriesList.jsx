import { Eye, Inbox, Trash2 } from 'lucide-react';
import TableActionGroup from '../../components/common/TableActionGroup';
import { useLanguage } from '../../i18n';
import { INQUIRY_STATUS_KEYS, getInquiryBadgeClass } from './supportConstants';

const VIEW_DESKTOP_CLASS =
  'p-1.5 text-[var(--color-purple-badge-text)] dark:text-[var(--color-purple-badge-dark-text)] hover:bg-[var(--color-purple-badge-bg)] dark:hover:bg-[var(--color-purple-badge-dark-bg)] rounded-md transition-all active:scale-90 hover:scale-105 cursor-pointer inline-flex';
const DELETE_BASE_CLASS =
  'p-1.5 text-[var(--color-danger-text)] dark:text-[var(--color-danger-dark-text)] hover:bg-[var(--color-danger-bg)] dark:hover:bg-[var(--color-danger-dark-bg)] rounded-md transition-all';

export default function SupportInquiriesList({
  inquiries = [],
  startIndex = 0,
  onInspect,
  onDelete,
}) {
  const { t } = useLanguage();

  const formatStatusLabel = (status) => {
    const key = INQUIRY_STATUS_KEYS[status];
    const fallback = String(status || 'open').replace('_', ' ');
    return key ? t(key, fallback) : fallback;
  };

  const buildActions = (inq, isDesktop = false) => {
    const actions = [
      {
        key: 'view',
        label: t('support.actionInspectResolve', 'Inspect & Resolve'),
        icon: Eye,
        ...(isDesktop ? { className: VIEW_DESKTOP_CLASS } : {}),
        onClick: () => onInspect(inq),
      },
    ];
    if (onDelete) {
      actions.push({
        key: 'delete',
        label: t('support.actionDeleteInquiry', 'Delete Inquiry'),
        icon: Trash2,
        className: `${DELETE_BASE_CLASS} ${isDesktop ? 'active:scale-90 hover:scale-105 ' : ''}cursor-pointer inline-flex`,
        onClick: () => onDelete(inq),
      });
    }
    return actions;
  };

  return (
    <>
      {/* Mobile Cards */}
      <div className="sm:hidden divide-y divide-[var(--color-border-subtle-light)] dark:divide-[var(--color-border-dark)]">
        {inquiries.length > 0 ? (
          inquiries.map((inq) => (
            <div
              key={inq.id}
              onClick={() => onInspect(inq)}
              className="p-4 hover:bg-[var(--color-surface-hover-light)] dark:hover:bg-[var(--color-surface-hover-dark)]/50 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-xs font-mono font-bold text-[#003E83] dark:text-blue-400">
                  {inq.ticket_code}
                </span>
                <span
                  className={`inline-flex items-center px-2 py-0.5 text-[10px] font-bold rounded-md border capitalize ${getInquiryBadgeClass(inq.status)}`}
                >
                  {formatStatusLabel(inq.status)}
                </span>
              </div>
              <p className="text-sm font-semibold text-[var(--color-text-primary-light)] dark:text-[var(--color-white)]">
                {inq.subject || t('support.defaultInquirySubject', 'Tourist Support Inquiry')}
              </p>
              <p className="text-xs text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mt-0.5">
                {inq.name} • {inq.email}
              </p>
              <p className="text-xs text-[var(--color-text-muted-light)] dark:text-[var(--color-text-secondary-dark)] mt-1 line-clamp-2">
                {inq.message}
              </p>
              <div
                className="flex items-center justify-end gap-1 mt-3 pt-2 border-t border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)]"
                onClick={(e) => e.stopPropagation()}
              >
                <TableActionGroup actions={buildActions(inq, false)} />
              </div>
            </div>
          ))
        ) : (
          <div className="text-center py-12 px-4">
            <Inbox className="w-12 h-12 text-blue-500 mx-auto mb-2 opacity-80" />
            <h3 className="text-base font-semibold text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] mb-1">
              {t('support.emptyInquiriesTitle', 'No traveler inquiries found')}
            </h3>
            <p className="text-xs text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)]">
              {t('support.emptyInquiriesSubtitle', 'Try adjusting your search or status filter')}
            </p>
          </div>
        )}
      </div>

      {/* Desktop Table */}
      <div className="hidden sm:block overflow-x-auto">
        <table className="w-full text-left divide-y divide-[var(--color-border-subtle-light)] dark:divide-[var(--color-border-dark)] table-auto">
          <thead className="bg-[var(--color-surface-hover-light)]/50 dark:bg-[var(--color-surface-hover-dark)]/50">
            <tr>
              <th className="pl-4 pr-2 py-3.5 text-xs font-medium text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] uppercase tracking-wider w-10 text-center">
                #
              </th>
              <th className="px-4 py-3.5 text-xs font-medium text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] uppercase tracking-wider">
                {t('support.thTicketTraveler', 'Ticket & Traveler')}
              </th>
              <th className="px-3 py-3.5 text-xs font-medium text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] uppercase tracking-wider">
                {t('support.thSubjectMessage', 'Subject & Message')}
              </th>
              <th className="px-3 py-3.5 text-xs font-medium text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] uppercase tracking-wider whitespace-nowrap w-32">
                {t('support.thStatus', 'Status')}
              </th>
              <th className="pl-3 pr-4 py-3.5 text-right text-xs font-medium text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] uppercase tracking-wider w-24 whitespace-nowrap">
                {t('support.thActions', 'Actions')}
              </th>
            </tr>
          </thead>
          <tbody className="bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] divide-y divide-[var(--color-border-light)] dark:divide-[var(--color-border-dark)]">
            {inquiries.length > 0 ? (
              inquiries.map((inq, index) => (
                <tr
                  key={inq.id}
                  className="hover:bg-[var(--color-surface-hover-light)] dark:hover:bg-[var(--color-surface-hover-dark)]/50 transition-colors"
                >
                  <td className="pl-4 pr-2 py-3.5 whitespace-nowrap text-xs font-medium text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] font-mono text-center">
                    {startIndex + index + 1}
                  </td>
                  <td className="px-4 py-3.5 whitespace-nowrap">
                    <div className="text-xs font-mono font-bold text-[#003E83] dark:text-blue-400">
                      {inq.ticket_code}
                    </div>
                    <div className="text-xs md:text-sm font-semibold text-[var(--color-text-primary-light)] dark:text-[var(--color-white)]">
                      {inq.name}
                    </div>
                    <div className="text-xs text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)]">
                      {inq.email}
                    </div>
                  </td>
                  <td className="px-3 py-3.5 text-xs max-w-md">
                    <div className="font-semibold text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] truncate">
                      {inq.subject || t('support.defaultInquirySubject', 'Tourist Support Inquiry')}
                    </div>
                    <div className="text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] line-clamp-1 mt-0.5">
                      {inq.message}
                    </div>
                  </td>
                  <td className="px-3 py-3.5 whitespace-nowrap">
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 text-xs font-semibold rounded-md border capitalize ${getInquiryBadgeClass(inq.status)}`}
                    >
                      {formatStatusLabel(inq.status)}
                    </span>
                  </td>
                  <td className="pl-3 pr-4 py-3.5 whitespace-nowrap text-right text-xs">
                    <TableActionGroup actions={buildActions(inq, true)} />
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={5} className="px-6 py-12 text-center">
                  <Inbox className="w-10 h-10 text-blue-500 mx-auto mb-2 opacity-80" />
                  <p className="text-sm font-semibold text-[var(--color-text-primary-light)] dark:text-[var(--color-white)]">
                    {t('support.emptyInquiriesTitle', 'No traveler inquiries found')}
                  </p>
                  <p className="text-xs text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mt-1">
                    {t('support.emptyInquiriesSubtitle', 'Try adjusting your search or filter criteria')}
                  </p>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
