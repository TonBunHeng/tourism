import { ChevronDown, Download, RotateCw, Trash2, CheckCircle2, AlertTriangle, Clock, Archive, Loader2, Inbox, Copy } from 'lucide-react';
import SimplePagination from '../../../components/common/SimplePagination';
import { EXPORT_KINDS, formatBytes, formatDateTime } from './exportOptions';
import { card, control, textPrimary, textSecondary, textMuted, divider, iconBtn } from './exportUi';

const STATUS = {
  ready: { icon: CheckCircle2, key: 'reportExports.statusReady', fallback: 'Ready', cls: 'text-emerald-700 bg-emerald-50 border-emerald-200 dark:text-emerald-400 dark:bg-emerald-950/40 dark:border-emerald-900/60' },
  failed: { icon: AlertTriangle, key: 'reportExports.statusFailed', fallback: 'Failed', cls: 'text-red-700 bg-red-50 border-red-200 dark:text-red-400 dark:bg-red-950/40 dark:border-red-900/60' },
  processing: { icon: Clock, key: 'reportExports.statusProcessing', fallback: 'Processing', cls: 'text-amber-700 bg-amber-50 border-amber-200 dark:text-amber-400 dark:bg-amber-950/40 dark:border-amber-900/60' },
  expired: { icon: Archive, key: 'reportExports.statusExpired', fallback: 'Expired', cls: 'text-slate-600 bg-slate-50 border-slate-200 dark:text-slate-400 dark:bg-slate-800/40 dark:border-slate-700' },
};

function StatusBadge({ status, t }) {
  const s = STATUS[status] || STATUS.processing;
  const Icon = s.icon;
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold rounded-md border whitespace-nowrap ${s.cls}`}>
      <Icon className="w-3.5 h-3.5" />
      {t(s.key, s.fallback)}
    </span>
  );
}

function kindLabel(kind, t) {
  const k = EXPORT_KINDS.find((x) => x.value === kind);
  return k ? t(k.key, k.fallback) : kind;
}

/** Report history: every generated file, with download / run again / delete. */
export default function ExportHistory({
  exports,
  meta,
  loading,
  page,
  onPageChange,
  kindFilter,
  onKindFilterChange,
  kinds,
  busyId,
  onDownload,
  onRerun,
  onLoad,
  onDelete,
  showOwner,
  t,
}) {
  const perPage = meta.per_page || 10;
  const startIndex = (page - 1) * perPage;
  const endIndex = Math.min(startIndex + exports.length, meta.total || 0);

  return (
    <section className={`${card} overflow-hidden`}>
      <div className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-4 sm:p-5 border-b ${divider}`}>
        <div>
          <h2 className={`text-base font-semibold ${textPrimary}`}>{t('reportExports.history', 'Report history')}</h2>
          <p className={`text-xs mt-0.5 ${textSecondary}`}>
            {t('reportExports.historySub', 'Files are kept for {days} days, then removed. Run an export again to rebuild it with current data.', { days: meta.retention_days || 30 })}
          </p>
        </div>
        {kinds.length > 1 && (
          <label className="relative block w-full sm:w-auto">
            <span className="sr-only">{t('reportExports.filterKind', 'Type')}</span>
            <select value={kindFilter} onChange={(e) => onKindFilterChange(e.target.value)} className={`appearance-none w-full sm:w-auto pl-3 pr-8 py-2 cursor-pointer ${control}`}>
              <option value="all">{t('reportExports.allKinds', 'All types')}</option>
              {EXPORT_KINDS.filter((k) => kinds.includes(k.value)).map((k) => (
                <option key={k.value} value={k.value}>{t(k.key, k.fallback)}</option>
              ))}
            </select>
            <ChevronDown className={`absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none ${textMuted}`} />
          </label>
        )}
      </div>

      {loading && exports.length === 0 ? (
        <div className="p-5 space-y-2" aria-hidden="true">
          {[0, 1, 2, 3].map((i) => <div key={i} className="h-10 rounded-md bg-[var(--color-surface-hover-light)] dark:bg-[var(--color-surface-hover-dark)] animate-pulse" />)}
        </div>
      ) : exports.length === 0 ? (
        <div className="py-12 px-4 text-center">
          <Inbox className={`w-8 h-8 mx-auto mb-2 ${textMuted}`} />
          <p className={`text-sm font-medium ${textPrimary}`}>{t('reportExports.noHistory', 'No exports yet')}</p>
          <p className={`text-xs mt-1 ${textMuted}`}>{t('reportExports.noHistoryHint', 'Files you generate appear here.')}</p>
        </div>
      ) : (
        <div className={`overflow-x-auto transition-opacity ${loading ? 'opacity-60' : ''}`}>
          <table className="w-full text-left text-xs md:text-sm">
            <thead>
              <tr className={`border-b ${divider} bg-[var(--color-surface-hover-light)]/60 dark:bg-[var(--color-surface-hover-dark)]/40`}>
                <th className={`px-4 py-2.5 font-semibold ${textSecondary}`}>{t('reportExports.colName', 'Export')}</th>
                <th className={`px-3 py-2.5 font-semibold ${textSecondary}`}>{t('reportExports.colType', 'Type')}</th>
                <th className={`px-3 py-2.5 font-semibold text-right ${textSecondary}`}>{t('reportExports.colRows', 'Rows')}</th>
                <th className={`px-3 py-2.5 font-semibold text-right ${textSecondary}`}>{t('reportExports.colSize', 'Size')}</th>
                {showOwner && <th className={`px-3 py-2.5 font-semibold ${textSecondary}`}>{t('reportExports.colBy', 'By')}</th>}
                <th className={`px-3 py-2.5 font-semibold ${textSecondary}`}>{t('reportExports.colCreated', 'Created')}</th>
                <th className={`px-3 py-2.5 font-semibold ${textSecondary}`}>{t('reportExports.colStatus', 'Status')}</th>
                <th className={`px-4 py-2.5 font-semibold text-right ${textSecondary}`}>{t('reportExports.colActions', 'Actions')}</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${divider}`}>
              {exports.map((e) => {
                const busy = busyId === e.id;
                const sheets = (e.sheets || []).filter((s) => s.name);
                return (
                  <tr key={e.id} className="align-top hover:bg-[var(--color-surface-hover-light)]/50 dark:hover:bg-[var(--color-surface-hover-dark)]/30">
                    <td className="px-4 py-3 min-w-[16rem] max-w-[26rem]">
                      <p className={`font-semibold truncate ${textPrimary}`} title={e.name}>{e.name}</p>
                      <p className={`text-[11px] mt-0.5 ${textMuted}`}>
                        {e.format.toUpperCase()}
                        {e.filters_label ? ` · ${e.filters_label}` : ''}
                        {e.template ? ` · ${t('reportExports.fromTemplate', 'from "{name}"', { name: e.template.name })}` : ''}
                      </p>
                      {e.status === 'failed' && e.error && <p className="text-[11px] mt-0.5 text-red-600 dark:text-red-400">{e.error}</p>}
                      {sheets.some((s) => s.truncated) && (
                        <p className="text-[11px] mt-0.5 text-amber-700 dark:text-amber-400 flex items-center gap-1">
                          <AlertTriangle className="w-3 h-3" />
                          {t('reportExports.truncatedSheets', 'Some sheets hit the row limit. Narrow the period.')}
                        </p>
                      )}
                    </td>
                    <td className={`px-3 py-3 whitespace-nowrap ${textSecondary}`}>{kindLabel(e.kind, t)}</td>
                    <td
                      className={`px-3 py-3 text-right tabular-nums whitespace-nowrap ${textPrimary}`}
                      title={sheets.map((s) => `${s.name}: ${s.rows}`).join('\n')}
                    >
                      {e.row_count == null ? '—' : e.row_count.toLocaleString()}
                      {sheets.length > 1 && <span className={`block text-[11px] ${textMuted}`}>{t('reportExports.sheetsCount', '{count} sheets', { count: sheets.length })}</span>}
                    </td>
                    <td className={`px-3 py-3 text-right tabular-nums whitespace-nowrap ${textSecondary}`}>{formatBytes(e.file_size)}</td>
                    {showOwner && <td className={`px-3 py-3 whitespace-nowrap ${textSecondary}`}>{e.is_mine ? t('reportExports.you', 'You') : e.user?.name || '—'}</td>}
                    <td className={`px-3 py-3 whitespace-nowrap ${textSecondary}`}>{formatDateTime(e.created_at)}</td>
                    <td className="px-3 py-3"><StatusBadge status={e.status} t={t} /></td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-0.5">
                        <button type="button" onClick={() => onDownload(e)} disabled={e.status !== 'ready' || busy} className={`${iconBtn} hover:!text-emerald-600`} title={t('reportExports.download', 'Download')} aria-label={t('reportExports.download', 'Download')}>
                          <Download className="w-4 h-4" />
                        </button>
                        <button type="button" onClick={() => onRerun(e)} disabled={busy} className={`${iconBtn} hover:!text-[#003E83] dark:hover:!text-blue-400`} title={t('reportExports.rerun', 'Run again with current data')} aria-label={t('reportExports.rerun', 'Run again with current data')}>
                          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <RotateCw className="w-4 h-4" />}
                        </button>
                        <button type="button" onClick={() => onLoad(e)} className={iconBtn} title={t('reportExports.loadSettings', 'Copy settings to the form')} aria-label={t('reportExports.loadSettings', 'Copy settings to the form')}>
                          <Copy className="w-4 h-4" />
                        </button>
                        <button type="button" onClick={() => onDelete(e)} disabled={busy} className={`${iconBtn} hover:!text-red-600`} title={t('reportExports.delete', 'Delete')} aria-label={t('reportExports.delete', 'Delete')}>
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="px-4 sm:px-5">
        <SimplePagination
          currentPage={page}
          totalPages={meta.last_page || 1}
          onPageChange={onPageChange}
          startIndex={startIndex}
          endIndex={endIndex}
          totalRecords={meta.total || 0}
          label={t('reportExports.paginationLabel', 'exports')}
        />
      </div>
    </section>
  );
}
