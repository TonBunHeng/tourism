// Shared chart settings and number formats for the detailed report sections.
// Colours are CSS variables (see styles/globals.css) so light and dark mode swap in one place.

export const SERIES = ['var(--viz-series-1)', 'var(--viz-series-2)', 'var(--viz-series-3)', 'var(--viz-series-4)'];
export const ORDINAL = ['var(--viz-ordinal-1)', 'var(--viz-ordinal-2)', 'var(--viz-ordinal-3)'];
export const MUTED = 'var(--viz-muted)';
export const SURFACE = 'var(--viz-surface)';

export const axisProps = {
  stroke: 'var(--viz-axis)',
  tick: { fontSize: 11, fill: 'var(--viz-ink-secondary)' },
  tickLine: false,
};

export const gridProps = { stroke: 'var(--viz-grid)', vertical: false };

export const money = (v) =>
  v === null || v === undefined
    ? '—'
    : `$${Number(v).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const moneyShort = (v) => {
  const n = Number(v || 0);
  if (Math.abs(n) >= 1000) return `$${(n / 1000).toLocaleString(undefined, { maximumFractionDigits: 1 })}K`;
  return `$${n.toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
};

export const num = (v) => (v === null || v === undefined ? '—' : Number(v).toLocaleString());

export const pct = (v) =>
  v === null || v === undefined ? '—' : `${Number(v).toLocaleString(undefined, { maximumFractionDigits: 1 })}%`;

export const titleCase = (v) =>
  String(v || '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());

/** Percent change between two values, or null when there is nothing to compare. */
export const percentChange = (current, previous) => {
  if (current === null || current === undefined || previous === null || previous === undefined) return null;
  if (Number(previous) === 0) return Number(current) === 0 ? 0 : null;
  return Math.round(((Number(current) - Number(previous)) / Math.abs(Number(previous))) * 1000) / 10;
};
