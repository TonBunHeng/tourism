import { BarChart3, Table2, Info, AlertTriangle, TrendingUp, TrendingDown } from 'lucide-react';

const inkPrimary = 'text-[var(--color-text-primary-light)] dark:text-[var(--color-white)]';
const inkSecondary = 'text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)]';
const cardBorder = 'border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)]';

/** A report card with a title, an optional chart/table toggle and a body. */
export function InsightCard({ title, subtitle, view, onViewChange, t, children, className = '' }) {
  return (
    <section className={`bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] rounded-md shadow-xs ${cardBorder} p-4 sm:p-5 flex flex-col ${className}`}>
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="min-w-0">
          <h3 className={`font-semibold text-sm md:text-base ${inkPrimary}`}>{title}</h3>
          {subtitle && <p className={`text-xs mt-0.5 ${inkSecondary}`}>{subtitle}</p>}
        </div>
        {onViewChange && <ViewToggle view={view} onChange={onViewChange} t={t} />}
      </div>
      <div className="flex-1 min-w-0">{children}</div>
    </section>
  );
}

/** Chart / table switch: every chart has a table with the same numbers. */
export function ViewToggle({ view, onChange, t }) {
  const btn = (key, Icon, label) => (
    <button
      type="button"
      onClick={() => onChange(key)}
      aria-pressed={view === key}
      title={label}
      aria-label={label}
      className={`p-1.5 rounded-sm cursor-pointer transition-colors ${
        view === key
          ? `bg-[var(--color-white)] dark:bg-zinc-900 shadow-xs ${inkPrimary}`
          : `${inkSecondary} hover:text-gray-900 dark:hover:text-white`
      }`}
    >
      <Icon className="w-3.5 h-3.5" />
    </button>
  );
  return (
    <div className="flex items-center gap-0.5 bg-gray-100 dark:bg-zinc-800/80 p-0.5 rounded-md shrink-0">
      {btn('chart', BarChart3, t('reportInsights.viewChart', 'Chart'))}
      {btn('table', Table2, t('reportInsights.viewTable', 'Table'))}
    </div>
  );
}

/** Row of headline numbers. tone "critical" adds a warning icon (never colour alone). */
export function StatTiles({ items }) {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
      {items.map((item) => (
        <div key={item.label} className={`bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] rounded-md p-4 shadow-xs ${cardBorder}`}>
          <p className={`text-xs font-medium flex items-center gap-1.5 ${inkSecondary}`}>
            {item.tone === 'critical' && <AlertTriangle className="w-3.5 h-3.5 text-[var(--viz-critical)] shrink-0" aria-hidden="true" />}
            <span className="truncate">{item.label}</span>
          </p>
          <p className={`text-lg md:text-xl font-semibold mt-1 tracking-tight ${inkPrimary}`}>{item.value}</p>
          {item.delta && <div className="mt-1">{item.delta}</div>}
          {item.sub && <p className={`text-[11px] mt-1 ${inkSecondary}`}>{item.sub}</p>}
        </div>
      ))}
    </div>
  );
}

/** Signed change vs the previous period; green when the move is good, with an arrow. */
export function Delta({ value, invert = false, label }) {
  if (value === null || value === undefined) return null;
  if (value === 0) return <span className={`text-[11px] ${inkSecondary}`}>{label ? `±0% ${label}` : '±0%'}</span>;
  const up = value > 0;
  const good = invert ? !up : up;
  const Icon = up ? TrendingUp : TrendingDown;
  return (
    <span className="inline-flex items-center gap-1 text-[11px]">
      <span className={`inline-flex items-center gap-0.5 font-semibold ${good ? 'text-[var(--color-success-text)] dark:text-[var(--color-success-dark-text)]' : 'text-[var(--color-danger-text)] dark:text-[var(--color-danger-dark-text)]'}`}>
        <Icon className="w-3 h-3" aria-hidden="true" />
        {`${up ? '+' : '−'}${Math.abs(value).toLocaleString(undefined, { maximumFractionDigits: 1 })}%`}
      </span>
      {label && <span className={inkSecondary}>{label}</span>}
    </span>
  );
}

/**
 * Ranked horizontal bars (one hue), largest first unless `sort` is false.
 * Each row: name, a bar on a shared scale, and one value at the end.
 */
export function RankedBars({ rows, valueKey, format = String, labelKey = 'name', sort = true, max, color = 'var(--viz-series-1)', describe, emptyText }) {
  const list = sort ? [...rows].sort((a, b) => Number(b[valueKey] || 0) - Number(a[valueKey] || 0)) : rows;
  const top = max ?? Math.max(0, ...list.map((r) => Number(r[valueKey] || 0)));
  if (!list.length || (top === 0 && max === undefined)) return <EmptyNote text={emptyText} />;

  return (
    <ul className="space-y-2.5">
      {list.map((row, i) => {
        const value = Number(row[valueKey] || 0);
        const width = top > 0 ? Math.max((value / top) * 100, value > 0 ? 1.5 : 0) : 0;
        return (
          <li key={row.id ?? row[labelKey] ?? i} className="group" title={describe ? describe(row) : undefined}>
            <div className="flex items-baseline justify-between gap-3 text-xs mb-1">
              <span className={`truncate font-medium ${inkPrimary}`}>{row[labelKey]}</span>
              <span className={`shrink-0 tabular-nums font-semibold ${inkPrimary}`}>{format(row[valueKey])}</span>
            </div>
            <div className="h-2 rounded-sm bg-[var(--viz-track)] overflow-hidden">
              <div
                className="h-full rounded-r-[4px] transition-[width] duration-500 group-hover:opacity-80"
                style={{ width: `${width}%`, backgroundColor: typeof color === 'function' ? color(row, i) : color }}
              />
            </div>
            {describe && <p className={`text-[11px] mt-0.5 ${inkSecondary}`}>{describe(row)}</p>}
          </li>
        );
      })}
    </ul>
  );
}

/** Plain table; columns: [{ key, label, align, format }]. */
export function DataTable({ columns, rows, emptyText }) {
  if (!rows?.length) return <EmptyNote text={emptyText} />;
  return (
    <div className="overflow-x-auto -mx-1">
      <table className="w-full text-xs">
        <thead>
          <tr className="border-b border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)]">
            {columns.map((c) => (
              <th key={c.key} scope="col" className={`py-2 px-2 font-semibold whitespace-nowrap ${inkSecondary} ${c.align === 'right' ? 'text-right' : 'text-left'}`}>
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={row.id ?? row.label ?? i} className="border-b last:border-0 border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)]">
              {columns.map((c) => (
                <td key={c.key} className={`py-2 px-2 whitespace-nowrap ${inkPrimary} ${c.align === 'right' ? 'text-right tabular-nums' : ''}`}>
                  {c.format ? c.format(row[c.key], row) : (row[c.key] ?? '—')}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Legend: a colour swatch beside each name (text stays in text colours). */
export function SeriesLegend({ items }) {
  return (
    <div className={`flex flex-wrap items-center gap-x-4 gap-y-1 mb-3 text-xs ${inkSecondary}`}>
      {items.map((item) => (
        <span key={item.label} className="inline-flex items-center gap-1.5">
          {item.line ? (
            <span className="w-4 h-0.5 rounded-full" style={{ backgroundColor: item.color }} />
          ) : (
            <span className="w-2.5 h-2.5 rounded-xs" style={{ backgroundColor: item.color }} />
          )}
          {item.label}
        </span>
      ))}
    </div>
  );
}

/** Recharts tooltip body: title plus one row per series. */
export function ChartTooltip({ active, payload, label, rows }) {
  if (!active || !payload?.length) return null;
  const datum = payload[0]?.payload || {};
  const lines = rows(datum, label);
  return (
    <div className="bg-[var(--color-white)] dark:bg-zinc-900 border border-gray-200 dark:border-zinc-700 p-2.5 rounded-md shadow-md text-xs space-y-1 min-w-[170px]">
      <p className={`font-semibold pb-1 border-b border-gray-100 dark:border-zinc-800 ${inkPrimary}`}>{lines.title ?? label}</p>
      {lines.items.map((item) => (
        <div key={item.label} className={`flex items-center justify-between gap-4 ${inkSecondary}`}>
          <span className="flex items-center gap-1.5">
            {item.color && <span className="w-2 h-2 rounded-xs" style={{ backgroundColor: item.color }} />}
            {item.label}
          </span>
          <span className={`font-semibold tabular-nums ${inkPrimary}`}>{item.value}</span>
        </div>
      ))}
    </div>
  );
}

/** Wraps a chart; shows the empty message over it when there is nothing to plot. */
export function ChartFrame({ height = 240, empty, emptyText, children }) {
  return (
    <div className="relative w-full" style={{ height }}>
      {empty && (
        <div className="absolute inset-0 z-10 flex items-center justify-center pointer-events-none">
          <EmptyNote text={emptyText} />
        </div>
      )}
      {children}
    </div>
  );
}

export function EmptyNote({ text }) {
  return (
    <p className={`flex items-center justify-center gap-1.5 text-xs py-6 text-center ${inkSecondary}`}>
      <Info className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      {text}
    </p>
  );
}

/** A note banner: info (default) or warning (with icon). */
export function Note({ children, tone = 'info' }) {
  const warning = tone === 'warning';
  return (
    <div
      className={`p-3 rounded-md border text-xs flex items-start gap-2 ${
        warning
          ? 'border-[var(--color-warning-border)] dark:border-[var(--color-warning-dark-border)] bg-[var(--color-warning-bg)] dark:bg-[var(--color-warning-dark-bg)] text-[var(--color-warning-text)] dark:text-[var(--color-warning-dark-text)]'
          : `${cardBorder} bg-[var(--color-surface-hover-light)] dark:bg-[var(--color-surface-hover-dark)] ${inkSecondary}`
      }`}
    >
      {warning ? <AlertTriangle className="w-4 h-4 shrink-0 mt-px" aria-hidden="true" /> : <Info className="w-4 h-4 shrink-0 mt-px" aria-hidden="true" />}
      <div>{children}</div>
    </div>
  );
}
