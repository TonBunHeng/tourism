import { ChevronDown, Database, FileBarChart, History, FileSpreadsheet, FileText, Save, Loader2, Info, PencilLine, X } from 'lucide-react';
import DateRangeFilter from '../DateRangeFilter';
import { isRangeComplete } from '../reportRange';
import { EXPORT_KINDS, EXPORT_DATASETS, EXPORT_SECTIONS, AUDIT_ROLES, AUDIT_ACTIONS, sheetCount } from './exportOptions';
import { card, control, textPrimary, textSecondary, textMuted, divider, primaryBtn, secondaryBtn } from './exportUi';

const KIND_ICONS = { datasets: Database, insights: FileBarChart, audit: History };

function Field({ label, hint, children }) {
  return (
    <div className="space-y-1.5">
      <p className={`text-xs font-semibold ${textPrimary}`}>{label}</p>
      {children}
      {hint && <p className={`text-[11px] ${textMuted}`}>{hint}</p>}
    </div>
  );
}

function Select({ value, onChange, label, children }) {
  return (
    <label className="relative block">
      <span className="sr-only">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className={`appearance-none w-full pl-3 pr-8 py-2 cursor-pointer ${control}`} aria-label={label}>
        {children}
      </select>
      <ChevronDown className={`absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none ${textMuted}`} />
    </label>
  );
}

function CheckGrid({ options, selected, onChange, t }) {
  const toggle = (value) =>
    onChange(selected.includes(value) ? selected.filter((v) => v !== value) : [...selected, value]);
  const allOn = selected.length === options.length;

  return (
    <div>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        {options.map((o) => {
          const on = selected.includes(o.value);
          return (
            <label
              key={o.value}
              className={`flex items-center gap-2 px-3 py-2 rounded-md border cursor-pointer text-xs md:text-sm transition-colors ${
                on
                  ? 'border-[#003E83]/40 bg-[#003E83]/5 dark:border-blue-400/40 dark:bg-blue-400/10'
                  : `${divider} hover:bg-[var(--color-surface-hover-light)] dark:hover:bg-[var(--color-surface-hover-dark)]`
              } ${textPrimary}`}
            >
              <input type="checkbox" checked={on} onChange={() => toggle(o.value)} className="w-4 h-4 accent-[#003E83] cursor-pointer" />
              <span className="truncate">{t(o.key, o.fallback)}</span>
            </label>
          );
        })}
      </div>
      <button
        type="button"
        onClick={() => onChange(allOn ? [] : options.map((o) => o.value))}
        className="mt-2 text-xs font-medium text-[#003E83] dark:text-blue-400 hover:underline cursor-pointer"
      >
        {allOn ? t('reportExports.clearAll', 'Clear all') : t('reportExports.selectAll', 'Select all')}
      </button>
    </div>
  );
}

/**
 * The "New export" form. The draft lives in the page so templates and history can load into it.
 */
export default function ExportBuilder({
  draft,
  setDraft,
  kinds,
  filterOptions,
  busy,
  editingTemplate,
  onGenerate,
  onSaveTemplate,
  onUpdateTemplate,
  onCancelEdit,
  t,
}) {
  const set = (patch) => setDraft((d) => ({ ...d, ...patch }));
  const sheets = sheetCount(draft);
  const csvAllowed = sheets === 1;
  const format = csvAllowed ? draft.format : 'xlsx';
  const rangeReady = isRangeComplete(draft.range);
  const nothingPicked =
    (draft.kind === 'datasets' && draft.datasets.length === 0) || (draft.kind === 'insights' && draft.sections.length === 0);
  const canSubmit = rangeReady && !nothingPicked && !busy;
  const usesLocation = draft.kind !== 'audit';

  const csvReason =
    draft.kind === 'insights'
      ? t('reportExports.csvInsightsReason', 'Detailed reports have several tables, so they export to Excel.')
      : t('reportExports.csvManyReason', 'CSV holds one dataset. Pick one dataset to use CSV.');

  return (
    <section className={`${card} p-4 sm:p-5`}>
      <div className="flex items-start justify-between gap-3 mb-4">
        <div>
          <h2 className={`text-base font-semibold ${textPrimary}`}>
            {editingTemplate
              ? t('reportExports.editingTemplate', 'Edit template: {name}', { name: editingTemplate.name })
              : t('reportExports.newExport', 'New export')}
          </h2>
          <p className={`text-xs mt-0.5 ${textSecondary}`}>
            {t('reportExports.newExportSub', 'Files are built on the server with every matching row, not just one page.')}
          </p>
        </div>
        {editingTemplate && (
          <button type="button" onClick={onCancelEdit} className={`${secondaryBtn} !px-2.5 !py-1.5`} title={t('reportExports.cancelEdit', 'Stop editing')}>
            <X className="w-4 h-4" />
            <span className="hidden sm:inline">{t('reportExports.cancelEdit', 'Stop editing')}</span>
          </button>
        )}
      </div>

      <div className="space-y-5">
        <Field label={t('reportExports.whatToExport', 'What to export')}>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2" role="radiogroup">
            {EXPORT_KINDS.filter((k) => kinds.includes(k.value)).map((k) => {
              const Icon = KIND_ICONS[k.value];
              const on = draft.kind === k.value;
              return (
                <button
                  key={k.value}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  disabled={Boolean(editingTemplate) && !on}
                  onClick={() => set({ kind: k.value })}
                  className={`text-left px-3 py-2.5 rounded-md border transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                    on
                      ? 'border-[#003E83] ring-1 ring-[#003E83] bg-[#003E83]/5 dark:border-blue-400 dark:ring-blue-400 dark:bg-blue-400/10'
                      : `${divider} hover:bg-[var(--color-surface-hover-light)] dark:hover:bg-[var(--color-surface-hover-dark)]`
                  }`}
                >
                  <span className={`flex items-center gap-2 text-sm font-semibold ${textPrimary}`}>
                    <Icon className="w-4 h-4 shrink-0" />
                    {t(k.key, k.fallback)}
                  </span>
                  <span className={`block text-[11px] mt-0.5 ${textMuted}`}>{t(k.descKey, k.descFallback)}</span>
                </button>
              );
            })}
          </div>
        </Field>

        {draft.kind === 'datasets' && (
          <Field label={t('reportExports.datasets', 'Datasets')} hint={t('reportExports.datasetsHint', 'Each dataset becomes its own sheet. Rows are records created in the period.')}>
            <CheckGrid options={EXPORT_DATASETS} selected={draft.datasets} onChange={(datasets) => set({ datasets })} t={t} />
          </Field>
        )}

        {draft.kind === 'insights' && (
          <Field label={t('reportExports.sections', 'Report sections')} hint={t('reportExports.sectionsHint', 'Each section adds a summary sheet and one sheet per table.')}>
            <CheckGrid options={EXPORT_SECTIONS} selected={draft.sections} onChange={(sections) => set({ sections })} t={t} />
          </Field>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <Field label={t('reportExports.period', 'Period')}>
            <DateRangeFilter value={draft.range} onChange={(range) => set({ range, auditPeriod: '' })} />
            {draft.kind === 'audit' && draft.auditPeriod && (
              <p className={`text-xs ${textMuted}`}>{t('reportExports.auditRollingPeriod', 'Uses the same rolling window as Users Tracking. Choose a period above to change it.')}</p>
            )}
          </Field>

          {draft.kind === 'datasets' && (
            <Field label={t('reportExports.status', 'Status')}>
              <Select value={draft.status} onChange={(status) => set({ status })} label={t('reportExports.status', 'Status')}>
                <option value="all">{t('reports.statusAllOptions', 'All Statuses')}</option>
                <option value="active">{t('reports.statusGroupActive', 'Active / Settled')}</option>
                <option value="pending">{t('reports.statusGroupPending', 'Pending')}</option>
                <option value="other">{t('reports.statusGroupOther', 'Other (cancelled, inactive, completed)')}</option>
              </Select>
            </Field>
          )}
        </div>

        {usesLocation && (
          <Field
            label={t('reportExports.filters', 'Filters')}
            hint={t('reportExports.filtersHint', 'Datasets that cannot be narrowed by a filter (for example users by province) are left out and listed in the file.')}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              <Select value={draft.provinceId} onChange={(provinceId) => set({ provinceId })} label={t('reports.filterProvince', 'Province')}>
                <option value="all">{t('reports.allProvinces', 'All Provinces')}</option>
                {filterOptions.provinces.map((p) => <option key={p.id} value={String(p.id)}>{p.name}</option>)}
              </Select>
              <Select value={draft.businessId} onChange={(businessId) => set({ businessId })} label={t('reports.filterBusiness', 'Business')}>
                <option value="all">{t('reports.allBusinesses', 'All Businesses')}</option>
                {filterOptions.businesses.map((b) => <option key={b.id} value={String(b.id)}>{b.name}</option>)}
              </Select>
              <Select value={draft.categoryId} onChange={(categoryId) => set({ categoryId })} label={t('reports.filterCategory', 'Category')}>
                <option value="all">{t('reports.allCategories', 'All Categories')}</option>
                {filterOptions.categories.map((c) => <option key={c.id} value={String(c.id)}>{c.name}</option>)}
              </Select>
              <Select value={draft.bookingType} onChange={(bookingType) => set({ bookingType })} label={t('reports.filterBookingType', 'Booking type')}>
                <option value="all">{t('reports.allBookingTypes', 'All Booking Types')}</option>
                {filterOptions.booking_types.map((type) => <option key={type} value={type}>{type.charAt(0).toUpperCase() + type.slice(1)}</option>)}
              </Select>
            </div>
          </Field>
        )}

        {draft.kind === 'audit' && (
          <Field label={t('reportExports.filters', 'Filters')} hint={t('reportExports.auditHint', 'The same filters as the Users Tracking page.')}>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <Select value={draft.role} onChange={(role) => set({ role })} label={t('tracking.roleAll', 'All Roles')}>
                <option value="all">{t('tracking.roleAll', 'All Roles')}</option>
                {AUDIT_ROLES.map((r) => <option key={r.value} value={r.value}>{t(r.key, r.fallback)}</option>)}
              </Select>
              <Select value={draft.action} onChange={(action) => set({ action })} label={t('tracking.actionAll', 'All Actions')}>
                <option value="all">{t('tracking.actionAll', 'All Actions')}</option>
                {AUDIT_ACTIONS.map((a) => <option key={a.value} value={a.value}>{t(a.key, a.fallback)}</option>)}
              </Select>
              <input
                type="search"
                value={draft.search}
                maxLength={120}
                onChange={(e) => set({ search: e.target.value })}
                placeholder={t('reportExports.auditSearch', 'Search user, action, IP…')}
                className={`w-full px-3 py-2 ${control}`}
              />
              <input type="text" value={draft.entityType} maxLength={80} onChange={(e) => set({ entityType: e.target.value })}
                aria-label={t('reportExports.auditEntity', 'Entity type')} placeholder={t('reportExports.auditEntity', 'Entity type')}
                className={`w-full px-3 py-2 ${control}`} />
              <input type="number" min="1" step="1" value={draft.userId} onChange={(e) => set({ userId: e.target.value })}
                aria-label={t('reportExports.auditUserId', 'User ID')} placeholder={t('reportExports.auditUserId', 'User ID')}
                className={`w-full px-3 py-2 ${control}`} />
            </div>
          </Field>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <Field label={t('reportExports.format', 'Format')} hint={!csvAllowed ? csvReason : null}>
            <div className="flex gap-2" role="radiogroup">
              {[
                { value: 'xlsx', icon: FileSpreadsheet, label: t('reportExports.formatXlsx', 'Excel (.xlsx)') },
                { value: 'csv', icon: FileText, label: t('reportExports.formatCsv', 'CSV (.csv)') },
              ].map(({ value, icon: Icon, label }) => {
                const on = format === value;
                const disabled = value === 'csv' && !csvAllowed;
                return (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    disabled={disabled}
                    onClick={() => set({ format: value })}
                    className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md border text-xs md:text-sm font-medium transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                      on
                        ? 'border-[#003E83] ring-1 ring-[#003E83] bg-[#003E83]/5 dark:border-blue-400 dark:ring-blue-400 dark:bg-blue-400/10'
                        : divider
                    } ${textPrimary}`}
                  >
                    <Icon className="w-4 h-4" />
                    {label}
                  </button>
                );
              })}
            </div>
          </Field>

          <Field label={t('reportExports.fileName', 'Name (optional)')}>
            <input
              type="text"
              value={draft.name}
              maxLength={150}
              onChange={(e) => set({ name: e.target.value })}
              placeholder={t('reportExports.fileNamePlaceholder', 'Named from the content when left empty')}
              className={`w-full px-3 py-2 ${control}`}
            />
          </Field>
        </div>

        {(!rangeReady || nothingPicked) && (
          <p className="flex items-center gap-2 text-xs text-amber-700 dark:text-amber-400">
            <Info className="w-4 h-4 shrink-0" />
            {!rangeReady
              ? t('reportExports.needRange', 'Choose both dates of the custom period.')
              : t('reportExports.needSelection', 'Choose at least one item to export.')}
          </p>
        )}

        <div className={`flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-4 border-t ${divider}`}>
          {editingTemplate ? (
            <button type="button" onClick={onUpdateTemplate} disabled={!rangeReady || nothingPicked || busy} className={secondaryBtn}>
              <PencilLine className="w-4 h-4" />
              {t('reportExports.updateTemplate', 'Update template')}
            </button>
          ) : (
            <button type="button" onClick={onSaveTemplate} disabled={!rangeReady || nothingPicked || busy} className={secondaryBtn}>
              <Save className="w-4 h-4" />
              {t('reportExports.saveTemplate', 'Save as template')}
            </button>
          )}
          <button type="button" onClick={onGenerate} disabled={!canSubmit} className={primaryBtn}>
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileSpreadsheet className="w-4 h-4" />}
            {busy ? t('reportExports.generating', 'Generating…') : t('reportExports.generate', 'Generate and download')}
          </button>
        </div>
      </div>
    </section>
  );
}
