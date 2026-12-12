import { Play, PencilLine, Copy, Trash2, Users, Bookmark, Loader2 } from 'lucide-react';
import { EXPORT_KINDS } from './exportOptions';
import { getRangeLabel } from '../reportRange';
import { card, textPrimary, textSecondary, textMuted, divider, iconBtn } from './exportUi';

function kindLabel(kind, t) {
  const k = EXPORT_KINDS.find((x) => x.value === kind);
  return k ? t(k.key, k.fallback) : kind;
}

/** Saved export settings: run one, load it into the form, or delete it. */
export default function TemplatesList({ templates, loading, busyId, editingId, onRun, onLoad, onDelete, t }) {
  return (
    <section className={`${card} p-4 sm:p-5 flex flex-col`}>
      <div className="mb-3">
        <h2 className={`text-base font-semibold ${textPrimary}`}>{t('reportExports.templates', 'Templates')}</h2>
        <p className={`text-xs mt-0.5 ${textSecondary}`}>
          {t('reportExports.templatesSub', 'Saved export settings. Relative periods such as "Last month" are worked out when the template runs.')}
        </p>
      </div>

      {loading && templates.length === 0 ? (
        <div className="space-y-2" aria-hidden="true">
          {[0, 1, 2].map((i) => <div key={i} className="h-14 rounded-md bg-[var(--color-surface-hover-light)] dark:bg-[var(--color-surface-hover-dark)] animate-pulse" />)}
        </div>
      ) : templates.length === 0 ? (
        <div className={`flex-1 flex flex-col items-center justify-center text-center py-8 px-4 rounded-md border border-dashed ${divider}`}>
          <Bookmark className={`w-6 h-6 mb-2 ${textMuted}`} />
          <p className={`text-sm font-medium ${textPrimary}`}>{t('reportExports.noTemplates', 'No templates yet')}</p>
          <p className={`text-xs mt-1 ${textMuted}`}>
            {t('reportExports.noTemplatesHint', 'Set up an export, then choose "Save as template" to run it again in one click.')}
          </p>
        </div>
      ) : (
        <ul className={`divide-y ${divider} -mx-1`}>
          {templates.map((tpl) => {
            const busy = busyId === tpl.id;
            const range = { preset: tpl.params?.period || tpl.params?.range || 'this_month', from: tpl.params?.from || '', to: tpl.params?.to || '' };
            return (
              <li key={tpl.id} className={`px-1 py-2.5 ${editingId === tpl.id ? 'bg-[#003E83]/5 dark:bg-blue-400/10 rounded-md' : ''}`}>
                <div className="flex items-start gap-2">
                  <div className="flex-1 min-w-0">
                    <p className={`text-sm font-semibold truncate ${textPrimary}`} title={tpl.name}>{tpl.name}</p>
                    <p className={`text-[11px] mt-0.5 ${textMuted}`}>
                      {kindLabel(tpl.kind, t)} · {tpl.format.toUpperCase()} · {getRangeLabel(range, t)}
                      {tpl.filters_label ? ` · ${tpl.filters_label}` : ''}
                    </p>
                    {(tpl.is_shared || !tpl.can_manage) && (
                      <p className={`text-[11px] mt-0.5 flex items-center gap-1 ${textMuted}`}>
                        <Users className="w-3 h-3 shrink-0" />
                        {tpl.can_manage
                          ? t('reportExports.sharedWithTeam', 'Shared with the team')
                          : t('reportExports.sharedBy', 'Shared by {name}', { name: tpl.user?.name || '—' })}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button type="button" onClick={() => onRun(tpl)} disabled={busy} className={`${iconBtn} hover:!text-[#003E83] dark:hover:!text-blue-400`} title={t('reportExports.runTemplate', 'Run now')} aria-label={t('reportExports.runTemplate', 'Run now')}>
                      {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => onLoad(tpl)}
                      className={iconBtn}
                      title={tpl.can_manage ? t('reportExports.editTemplate', 'Edit') : t('reportExports.copyTemplate', 'Use these settings')}
                      aria-label={tpl.can_manage ? t('reportExports.editTemplate', 'Edit') : t('reportExports.copyTemplate', 'Use these settings')}
                    >
                      {tpl.can_manage ? <PencilLine className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    </button>
                    {tpl.can_manage && (
                      <button type="button" onClick={() => onDelete(tpl)} disabled={busy} className={`${iconBtn} hover:!text-red-600`} title={t('reportExports.deleteTemplate', 'Delete')} aria-label={t('reportExports.deleteTemplate', 'Delete')}>
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
