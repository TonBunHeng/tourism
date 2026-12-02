/**
 * Normalizes and windows backend report trend items so multi-year `all_time`
 * series don't crowd SVG X-axes with 100+ empty months.
 */
export function normalizeTrendItems(trends = [], maxPoints = 12) {
  if (!Array.isArray(trends) || trends.length === 0) return [];

  const normalized = trends.map((t, idx) => ({
    ...t,
    label: t.label || t.date || `P${idx + 1}`,
    bookings: Number(t.bookings || 0),
    revenue: Number(t.revenue || 0),
    guests: Number(t.guest_visits ?? t.guests ?? t.visits ?? 0),
    active: Number(t.active !== undefined ? t.active : (t.confirmed || 0) + (t.completed || 0)),
    pending: Number(
      t.pending !== undefined
        ? t.pending
        : Math.max(0, Number(t.bookings || 0) - Number(t.active !== undefined ? t.active : (t.confirmed || 0) + (t.completed || 0)))
    ),
  }));

  if (normalized.length <= maxPoints) return normalized;

  const nowYm = new Date().toISOString().slice(0, 7);
  const hasActivity = (d) => d.bookings > 0 || d.revenue > 0 || d.guests > 0;

  let lastIdx = normalized.reduce((acc, d, idx) => (hasActivity(d) ? idx : acc), -1);
  const currentIdx = normalized.findIndex((d) => String(d.year_month || d.date || '').startsWith(nowYm));
  if (currentIdx > lastIdx) lastIdx = currentIdx;
  if (lastIdx === -1) lastIdx = normalized.length - 1;

  const firstActiveIdx = normalized.findIndex(hasActivity);
  let startIdx = Math.max(0, lastIdx - maxPoints + 1);
  if (firstActiveIdx !== -1 && firstActiveIdx < startIdx && lastIdx - firstActiveIdx + 1 <= maxPoints) {
    startIdx = firstActiveIdx;
  }

  return normalized.slice(startIdx, lastIdx + 1);
}

/**
 * Computes nearest point index from an SVG mousemove event for smooth crosshair tracking.
 */
export function getNearestChartIndex(event, count, padLeft, padRight, svgWidth) {
  if (!count || count <= 1) return 0;
  const rect = event.currentTarget.getBoundingClientRect();
  if (!rect.width) return null;
  const svgX = ((event.clientX - rect.left) / rect.width) * svgWidth;
  const plotW = Math.max(1, svgWidth - padLeft - padRight);
  const ratio = Math.min(1, Math.max(0, (svgX - padLeft) / plotW));
  return Math.round(ratio * (count - 1));
}

/**
 * Computes human-friendly rounded Y-axis tick intervals with slight top headroom.
 */
export function getNiceYAxis(maxValue, isCurrency = false, steps = 4) {
  if (!maxValue || maxValue <= 0) {
    const defaultStep = isCurrency ? 25 : 1;
    const ticks = Array.from({ length: steps + 1 }, (_, i) => i * defaultStep);
    return { max: ticks[ticks.length - 1], step: defaultStep, ticks };
  }

  if (!isCurrency && maxValue <= 2) {
    return { max: 4, step: 1, ticks: [0, 1, 2, 3, 4] };
  }

  // Give ~8% headroom so peaks don't sit flush against the top gridline
  const targetMax = maxValue * 1.08;
  const rawStep = targetMax / steps;
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const normalized = rawStep / magnitude;

  let niceStep = 1;
  if (normalized > 1) niceStep = 2;
  if (normalized > 2) niceStep = isCurrency ? 2.5 : 4;
  if (normalized > (isCurrency ? 2.5 : 4)) niceStep = 5;
  if (normalized > 5) niceStep = 10;

  let step = niceStep * magnitude;
  if (!isCurrency) {
    step = Math.max(1, Math.ceil(step));
  }

  const max = step * steps;
  const ticks = Array.from({ length: steps + 1 }, (_, i) => Math.round(i * step * 100) / 100);
  return { max, step, ticks };
}

/**
 * Formats dense "Mon YYYY" X-axis labels cleanly without overlapping across 12+ points.
 */
export function formatCompactAxisLabel(label, index, labels = []) {
  const str = String(label || '');
  if (labels.length <= 6) return str;

  const match = str.match(/^([A-Za-z]{3,})\s+(\d{4})$/);
  if (!match) return str;

  const month = match[1].slice(0, 3);
  const yearShort = `'${match[2].slice(2)}`;
  if (index === 0) return `${month} ${yearShort}`;

  const prevMatch = String(labels[index - 1] || '').match(/^([A-Za-z]{3,})\s+(\d{4})$/);
  if (prevMatch && prevMatch[2] !== match[2]) {
    return `${month} ${yearShort}`;
  }
  return month;
}

/**
 * Generates an SVG monotone cubic spline path (d3-shape `curveMonotoneX` / Steffen)
 * matching Recharts `type="monotone"`, guaranteed smooth without overshooting flat baselines.
 */
export function buildMonotoneSplinePath(points) {
  const n = points.length;
  if (n === 0) return '';
  if (n === 1) return `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  if (n === 2) {
    return `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)} L ${points[1].x.toFixed(1)} ${points[1].y.toFixed(1)}`;
  }

  const dx = new Array(n - 1);
  const slopes = new Array(n - 1);
  for (let i = 0; i < n - 1; i++) {
    dx[i] = Math.max(0.001, points[i + 1].x - points[i].x);
    slopes[i] = (points[i + 1].y - points[i].y) / dx[i];
  }

  const m = new Array(n).fill(0);
  for (let i = 1; i < n - 1; i++) {
    const s0 = slopes[i - 1];
    const s1 = slopes[i];
    if (s0 * s1 <= 0) {
      m[i] = 0;
    } else {
      const h0 = dx[i - 1];
      const h1 = dx[i];
      const p = (s0 * h1 + s1 * h0) / (h0 + h1);
      const sign = s0 < 0 ? -1 : 1;
      m[i] = sign * Math.min(Math.abs(s0), Math.abs(s1), 0.5 * Math.abs(p));
    }
  }

  // Endpoint slopes matching d3 slope2
  m[0] = slopes[0] === 0 ? 0 : (3 * slopes[0] - m[1]) / 2;
  if (m[0] * slopes[0] <= 0) m[0] = 0;
  else if (Math.abs(m[0]) > 2 * Math.abs(slopes[0])) m[0] = 2 * slopes[0];

  m[n - 1] = slopes[n - 2] === 0 ? 0 : (3 * slopes[n - 2] - m[n - 2]) / 2;
  if (m[n - 1] * slopes[n - 2] <= 0) m[n - 1] = 0;
  else if (Math.abs(m[n - 1]) > 2 * Math.abs(slopes[n - 2])) m[n - 1] = 2 * slopes[n - 2];

  let path = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    const cp1x = points[i].x + h;
    const cp1y = points[i].y + m[i] * h;
    const cp2x = points[i + 1].x - h;
    const cp2y = points[i + 1].y - m[i + 1] * h;
    path += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${points[i + 1].x.toFixed(1)} ${points[i + 1].y.toFixed(1)}`;
  }

  return path;
}
