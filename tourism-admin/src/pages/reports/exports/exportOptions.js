// Options and helpers for the Export Center (server-side report exports).
// Keys match what POST /reports/exports accepts.

export const EXPORT_KINDS = [
  { value: 'datasets', key: 'reportExports.kindDatasets', fallback: 'Datasets', descKey: 'reportExports.kindDatasetsDesc', descFallback: 'Raw records: one sheet per dataset' },
  { value: 'insights', key: 'reportExports.kindInsights', fallback: 'Detailed report', descKey: 'reportExports.kindInsightsDesc', descFallback: 'The figures and tables of the detailed reports' },
  { value: 'audit', key: 'reportExports.kindAudit', fallback: 'Audit log', descKey: 'reportExports.kindAuditDesc', descFallback: 'Staff and business-owner actions' },
];

export const EXPORT_DATASETS = [
  { value: 'bookings', key: 'reportExports.dsBookings', fallback: 'Bookings' },
  { value: 'payments', key: 'reportExports.dsPayments', fallback: 'Payments' },
  { value: 'payouts', key: 'reportExports.dsPayouts', fallback: 'Payouts' },
  { value: 'places', key: 'reportExports.dsPlaces', fallback: 'Places' },
  { value: 'events', key: 'reportExports.dsEvents', fallback: 'Events' },
  { value: 'tours', key: 'reportExports.dsTours', fallback: 'Tours' },
  { value: 'users', key: 'reportExports.dsUsers', fallback: 'Users' },
  { value: 'reviews', key: 'reportExports.dsReviews', fallback: 'Reviews' },
  { value: 'categories', key: 'reportExports.dsCategories', fallback: 'Categories' },
];

export const EXPORT_SECTIONS = [
  { value: 'payments', key: 'reportInsights.tabPayments', fallback: 'Payments' },
  { value: 'bookings', key: 'reportInsights.tabBookings', fallback: 'Bookings' },
  { value: 'finance', key: 'reportInsights.tabFinance', fallback: 'Finance' },
  { value: 'rankings', key: 'reportInsights.tabRankings', fallback: 'Rankings' },
  { value: 'users', key: 'reportInsights.tabUsers', fallback: 'Users' },
  { value: 'reviews', key: 'reportInsights.tabReviews', fallback: 'Reviews' },
];

export const AUDIT_ROLES = [
  { value: 'admin', key: 'tracking.roleAdmin', fallback: 'Admin Staff' },
  { value: 'guide_editor', key: 'tracking.roleGuideEditor', fallback: 'Content Editors' },
  { value: 'business_owner', key: 'tracking.roleBusinessOwner', fallback: 'Business Owners' },
];

export const AUDIT_ACTIONS = [
  { value: 'create', key: 'tracking.actionCreate', fallback: 'Created (Items)' },
  { value: 'update', key: 'tracking.actionUpdate', fallback: 'Updated (Edits)' },
  { value: 'delete', key: 'tracking.actionDelete', fallback: 'Deleted (Removals)' },
  { value: 'approve', key: 'tracking.actionApprove', fallback: 'Approved & Verified' },
  { value: 'reject', key: 'tracking.actionReject', fallback: 'Rejected & Suspended' },
  { value: 'auth', key: 'tracking.actionAuth', fallback: 'Logins & Sessions' },
];

export const EMPTY_DRAFT = {
  kind: 'datasets',
  format: 'xlsx',
  name: '',
  range: { preset: 'this_month', from: '', to: '' },
  datasets: EXPORT_DATASETS.map((d) => d.value),
  sections: EXPORT_SECTIONS.map((s) => s.value),
  status: 'all',
  provinceId: 'all',
  businessId: 'all',
  categoryId: 'all',
  bookingType: 'all',
  role: 'all',
  action: 'all',
  search: '',
  auditPeriod: '',
  entityType: '',
  userId: '',
};

/** Sheets the draft produces (CSV can hold only one). */
export function sheetCount(draft) {
  if (draft.kind === 'datasets') return draft.datasets.length;
  if (draft.kind === 'insights') return Math.max(2, draft.sections.length);
  return 1;
}

/** API params of a draft (the shape stored in templates and history). */
export function draftToParams(draft) {
  const p = { range: draft.range.preset };
  if (draft.range.preset === 'custom') {
    p.from = draft.range.from;
    p.to = draft.range.to;
  }
  const pick = (key, value) => {
    if (value && value !== 'all') p[key] = value;
  };
  if (draft.kind === 'datasets' || draft.kind === 'insights') {
    pick('province_id', draft.provinceId);
    pick('business_id', draft.businessId);
    pick('category_id', draft.categoryId);
    pick('booking_type', draft.bookingType);
  }
  if (draft.kind === 'datasets') {
    p.datasets = draft.datasets;
    pick('status', draft.status);
  }
  if (draft.kind === 'insights') p.sections = draft.sections;
  if (draft.kind === 'audit') {
    if (draft.auditPeriod) {
      p.range = 'all';
      p.period = draft.auditPeriod;
    }
    pick('role', draft.role);
    pick('action', draft.action);
    pick('search', draft.search.trim());
    pick('entity_type', draft.entityType);
    pick('user_id', draft.userId);
  }
  return p;
}

/** A draft rebuilt from stored params (template or history row). */
export function paramsToDraft(kind, format, params = {}, name = '') {
  const str = (v) => (v === undefined || v === null || v === '' ? 'all' : String(v));
  return {
    ...EMPTY_DRAFT,
    kind,
    format: format || 'xlsx',
    name,
    range: { preset: params.period || params.range || 'this_month', from: params.from || '', to: params.to || '' },
    datasets: params.datasets?.length ? params.datasets : EMPTY_DRAFT.datasets,
    sections: params.sections?.length ? params.sections : EMPTY_DRAFT.sections,
    status: str(params.status),
    provinceId: str(params.province_id),
    businessId: str(params.business_id),
    categoryId: str(params.category_id),
    bookingType: str(params.booking_type),
    role: str(params.role),
    action: str(params.action),
    search: params.search || '',
    auditPeriod: params.period || '',
    entityType: params.entity_type || '',
    userId: params.user_id ? String(params.user_id) : '',
  };
}

export function formatBytes(bytes) {
  const n = Number(bytes);
  if (!Number.isFinite(n) || n <= 0) return '—';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(n < 10 * 1024 ? 1 : 0)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export const FILE_TYPES = {
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  csv: 'text/csv;charset=utf-8',
};
