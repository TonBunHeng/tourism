import { CheckCircle2, Edit, Info, Trash2, XCircle } from 'lucide-react';
import TableActionGroup from '../../components/common/TableActionGroup';
import { getStatusColor } from '../../utils/StatusUtils';
import { useLanguage } from '../../i18n';
import { TYPE_META } from './supportConstants';

const EDIT_BASE_CLASS =
  'p-1.5 text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30 rounded-md transition-all';
const DELETE_BASE_CLASS =
  'p-1.5 text-[var(--color-danger-text)] dark:text-[var(--color-danger-dark-text)] hover:bg-[var(--color-danger-bg)] dark:hover:bg-[var(--color-danger-dark-bg)] rounded-md transition-all';

export default function SupportItemsList({
  items = [],
  startIndex = 0,
  onEdit,
  onToggleActive,
  onDelete,
}) {
  const { t } = useLanguage();

  const buildActions = (item, isDesktop = false) => {
    const motion = isDesktop ? 'active:scale-90 hover:scale-105 ' : '';
    const actions = [
      {
        key: 'edit',
        label: t('support.actionEdit', 'Edit'),
        icon: Edit,
        className: `${EDIT_BASE_CLASS} ${motion}cursor-pointer inline-flex`,
        onClick: () => onEdit(item),
      },
      {
        key: 'toggle',
        label: item.is_active
          ? t('support.actionSetInactive', 'Set Inactive')
          : t('support.actionSetActive', 'Set Active'),
        icon: item.is_active ? XCircle : CheckCircle2,
        onClick: () => onToggleActive(item),
      },
    ];
    if (onDelete) {
      actions.push({
        key: 'delete',
        label: t('support.actionDelete', 'Delete'),
        icon: Trash2,
        className: `${DELETE_BASE_CLASS} ${motion}cursor-pointer inline-flex`,
        onClick: () => onDelete(item),
      });
    }
    return actions;
  };

  return (
    <>
      {/* Mobile Cards */}
      <div className="sm:hidden divide-y divide-[var(--color-border-subtle-light)] dark:divide-[var(--color-border-dark)]">
        {items.length > 0 ? (
          items.map((item) => {
            const meta = TYPE_META[item.type] || TYPE_META.about;
            const TypeIcon = meta.icon;
            const typeLabel = t(meta.labelKey, meta.label);
            const statusKey = item.is_active ? 'Active' : 'Inactive';
            const statusText = item.is_active
              ? t('support.statusActive', 'Active')
              : t('support.statusInactive', 'Inactive');

            return (
              <div
                key={item.id}
                onClick={() => onEdit(item)}
                className="p-4 hover:bg-[var(--color-surface-hover-light)] dark:hover:bg-[var(--color-surface-hover-dark)]/50 transition-colors cursor-pointer"
              >
                <div className="flex items-start gap-3">
                  <div className={`w-10 h-10 rounded-md flex items-center justify-center shrink-0 ${meta.badge}`}>
                    <TypeIcon className="w-5 h-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] truncate">
                        {item.title}
                      </p>
                      <span
                        className={`shrink-0 inline-flex items-center px-2 py-0.5 text-[10px] font-bold rounded-md border ${getStatusColor(statusKey)}`}
                      >
                        {statusText}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mt-1 line-clamp-2">
                      {item.content}
                    </p>
                    <div className="flex items-center gap-2 mt-1.5 text-xs text-[var(--color-text-muted-light)] dark:text-[var(--color-text-secondary-dark)]">
                      <span className="font-medium">{typeLabel}</span>
                      <span>•</span>
                      <span>{item.category}</span>
                      {item.dial_number && (
                        <>
                          <span>•</span>
                          <span className="font-mono font-semibold">{item.dial_number}</span>
                        </>
                      )}
                    </div>
                    <div
                      className="flex items-center justify-end gap-1 mt-3 pt-2 border-t border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)]"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <TableActionGroup actions={buildActions(item, false)} />
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        ) : (
          <div className="text-center py-12 px-4">
            <Info className="w-12 h-12 text-blue-500 mx-auto mb-2 opacity-80" />
            <h3 className="text-base font-semibold text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] mb-1">
              {t('support.emptyItemsTitle', 'No support items found')}
            </h3>
            <p className="text-xs text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)]">
              {t('support.emptyItemsSubtitle', 'Try adjusting your search or filter criteria')}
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
                {t('support.thTitleSection', 'Title & Section')}
              </th>
              <th className="px-3 py-3.5 text-xs font-medium text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] uppercase tracking-wider">
                {t('support.thDescriptionAnswer', 'Description / Answer')}
              </th>
              <th className="px-3 py-3.5 text-xs font-medium text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] uppercase tracking-wider whitespace-nowrap w-44">
                {t('support.thCategoryTag', 'Category & Tag')}
              </th>
              <th className="px-3 py-3.5 text-xs font-medium text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] uppercase tracking-wider whitespace-nowrap w-28">
                {t('support.thStatus', 'Status')}
              </th>
              <th className="pl-3 pr-4 py-3.5 text-right text-xs font-medium text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] uppercase tracking-wider w-28 whitespace-nowrap">
                {t('support.thActions', 'Actions')}
              </th>
            </tr>
          </thead>
          <tbody className="bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] divide-y divide-[var(--color-border-light)] dark:divide-[var(--color-border-dark)]">
            {items.length > 0 ? (
              items.map((item, index) => {
                const meta = TYPE_META[item.type] || TYPE_META.about;
                const TypeIcon = meta.icon;
                const typeLabel = t(meta.labelKey, meta.label);
                const statusKey = item.is_active ? 'Active' : 'Inactive';
                const statusText = item.is_active
                  ? t('support.statusActive', 'Active')
                  : t('support.statusInactive', 'Inactive');

                return (
                  <tr
                    key={item.id}
                    className="hover:bg-[var(--color-surface-hover-light)] dark:hover:bg-[var(--color-surface-hover-dark)]/50 transition-colors group"
                  >
                    <td className="pl-4 pr-2 py-3.5 whitespace-nowrap text-xs font-medium text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] font-mono text-center">
                      {startIndex + index + 1}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-3">
                        <div className={`w-9 h-9 rounded-md flex items-center justify-center shrink-0 ${meta.badge}`}>
                          <TypeIcon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs md:text-sm font-semibold text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] line-clamp-1">
                            {item.title}
                          </p>
                          <p className="text-[11px] text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)]">
                            {typeLabel}
                            {item.subtitle ? ` • ${item.subtitle}` : ''}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3.5 text-xs text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] max-w-sm">
                      <div className="line-clamp-2">{item.content || '—'}</div>
                    </td>
                    <td className="px-3 py-3.5 whitespace-nowrap text-xs">
                      <div className="font-medium text-[var(--color-text-primary-light)] dark:text-[var(--color-white)]">
                        {item.category}
                      </div>
                      {item.dial_number ? (
                        <div className="font-mono text-[11px] text-[#003E83] dark:text-blue-400">
                          {t('support.dialLabel', 'Dial {number}', { number: item.dial_number })}
                          {item.full_number ? ` • ${item.full_number}` : ''}
                        </div>
                      ) : (
                        <div className="text-[11px] text-[var(--color-text-muted-light)] dark:text-[var(--color-text-secondary-dark)]">
                          {item.tag || t('support.orderLabel', 'Order #{order}', { order: item.sort_order ?? 0 })}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3.5 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-semibold rounded-md border ${getStatusColor(statusKey)}`}
                      >
                        {statusText}
                      </span>
                    </td>
                    <td className="pl-3 pr-4 py-3.5 whitespace-nowrap text-right text-xs">
                      <TableActionGroup actions={buildActions(item, true)} />
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={6} className="px-6 py-12 text-center">
                  <Info className="w-10 h-10 text-blue-500 mx-auto mb-2 opacity-80" />
                  <p className="text-sm font-semibold text-[var(--color-text-primary-light)] dark:text-[var(--color-white)]">
                    {t('support.emptyItemsTitle', 'No support items found')}
                  </p>
                  <p className="text-xs text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mt-1">
                    {t('support.emptyItemsSubtitle', 'Try adjusting your search or filter criteria')}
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
