// Date range presets shared by the Reports table and Reports Analytics.
// Preset values match what GET /reports/analytics accepts as `range`.

export const RANGE_PRESETS = [
  { value: 'all', key: 'reports.rangeAll', fallback: 'All Time' },
  { value: 'today', key: 'reports.rangeToday', fallback: 'Today' },
  { value: '7d', key: 'reports.range7d', fallback: 'Last 7 Days' },
  { value: '30d', key: 'reports.range30d', fallback: 'Last 30 Days' },
  { value: 'this_month', key: 'reports.rangeThisMonth', fallback: 'This Month' },
  { value: 'last_month', key: 'reports.rangeLastMonth', fallback: 'Last Month' },
  { value: 'this_quarter', key: 'reports.rangeThisQuarter', fallback: 'This Quarter' },
  { value: 'this_year', key: 'reports.rangeThisYear', fallback: 'This Year' },
  { value: 'last_year', key: 'reports.rangeLastYear', fallback: 'Last Year' },
  { value: 'custom', key: 'reports.rangeCustom', fallback: 'Custom Range' },
];

const pad = (n) => String(n).padStart(2, '0');
export const toDateString = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** A custom range is usable once both dates are set and in order. */
export const isRangeComplete = (range) =>
  range.preset !== 'custom' || (Boolean(range.from) && Boolean(range.to) && range.from <= range.to);

/**
 * Inclusive YYYY-MM-DD bounds for a range, or null for "all time" / an unfinished custom range.
 * Uses the browser's local date, like the date inputs do.
 */
export function resolveRangeDates(range, now = new Date()) {
  const y = now.getFullYear();
  const m = now.getMonth();
  const today = toDateString(now);
  const daysAgo = (n) => toDateString(new Date(y, m, now.getDate() - n));

  switch (range.preset) {
    case 'today': return { from: today, to: today };
    case '7d': return { from: daysAgo(6), to: today };
    case '30d': return { from: daysAgo(29), to: today };
    case 'this_month': return { from: toDateString(new Date(y, m, 1)), to: today };
    case 'last_month': return { from: toDateString(new Date(y, m - 1, 1)), to: toDateString(new Date(y, m, 0)) };
    case 'this_quarter': return { from: toDateString(new Date(y, Math.floor(m / 3) * 3, 1)), to: today };
    case 'this_year': return { from: `${y}-01-01`, to: today };
    case 'last_year': return { from: `${y - 1}-01-01`, to: `${y - 1}-12-31` };
    case 'custom': return isRangeComplete(range) && range.from ? { from: range.from, to: range.to } : null;
    default: return null;
  }
}

/** True when a record's date (or event span) falls inside the bounds. */
export function isInRange(bounds, date, endDate = null) {
  if (!bounds) return true;
  if (!date) return false;
  const start = String(date).slice(0, 10);
  const end = endDate ? String(endDate).slice(0, 10) : start;
  return start <= bounds.to && end >= bounds.from;
}

const formatDay = (value) => {
  const [yy, mm, dd] = String(value).split('-').map(Number);
  return new Date(yy, mm - 1, dd).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
};

/** "1 Nov 2026 – 30 Nov 2026" for a pair of YYYY-MM-DD dates. */
export const formatDateSpan = (from, to) => (from === to ? formatDay(from) : `${formatDay(from)} – ${formatDay(to)}`);

/** Readable name of the selected range. */
export function getRangeLabel(range, t) {
  if (range.preset === 'custom') {
    return isRangeComplete(range) && range.from
      ? formatDateSpan(range.from, range.to)
      : t('reports.rangeCustom', 'Custom Range');
  }
  const preset = RANGE_PRESETS.find((p) => p.value === range.preset) || RANGE_PRESETS[0];
  return t(preset.key, preset.fallback);
}
