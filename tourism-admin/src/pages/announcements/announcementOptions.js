export const AUDIENCE_OPTIONS = [
  { value: 'all', key: 'announcements.audienceAll' },
  { value: 'tourists', key: 'announcements.audienceTourists' },
  { value: 'business_owners', key: 'announcements.audienceBusinessOwners' },
  { value: 'guides', key: 'announcements.audienceGuides' },
  { value: 'staff', key: 'announcements.audienceStaff' },
  { value: 'business_customers', key: 'announcements.audienceBusinessCustomers' },
  { value: 'specific_users', key: 'announcements.audienceSpecificUsers' },
];

export const CATEGORY_OPTIONS = [
  { value: 'General', key: 'announcements.catGeneral' },
  { value: 'Offers', key: 'announcements.catOffers' },
  { value: 'Events', key: 'announcements.catEvents' },
  { value: 'Safety', key: 'announcements.catSafety' },
  { value: 'System', key: 'announcements.catSystem' },
];

export const STATUS_OPTIONS = [
  { value: 'sent', key: 'announcements.statusSent' },
  { value: 'scheduled', key: 'announcements.statusScheduled' },
  { value: 'sending', key: 'announcements.statusSending' },
  { value: 'cancelled', key: 'announcements.statusCancelled' },
  { value: 'failed', key: 'announcements.statusFailed' },
];

const TONES = {
  info: 'bg-[var(--color-info-bg)] text-[var(--color-info-text)] border-[var(--color-info-border)] dark:bg-[var(--color-info-dark-bg)] dark:text-[var(--color-info-dark-text)] dark:border-[var(--color-info-dark-border)]',
  success: 'bg-[var(--color-success-bg)] text-[var(--color-success-text)] border-[var(--color-success-border)] dark:bg-[var(--color-success-dark-bg)] dark:text-[var(--color-success-dark-text)] dark:border-[var(--color-success-dark-border)]',
  warning: 'bg-[var(--color-warning-bg)] text-[var(--color-warning-text)] border-[var(--color-warning-border)] dark:bg-[var(--color-warning-dark-bg)] dark:text-[var(--color-warning-dark-text)] dark:border-[var(--color-warning-dark-border)]',
  danger: 'bg-[var(--color-danger-bg)] text-[var(--color-danger-text)] border-[var(--color-danger-border)] dark:bg-[var(--color-danger-dark-bg)] dark:text-[var(--color-danger-dark-text)] dark:border-[var(--color-danger-dark-border)]',
  purple: 'bg-[var(--color-purple-badge-bg)] text-[var(--color-purple-badge-text)] border-[var(--color-purple-badge-border)] dark:bg-[var(--color-purple-badge-dark-bg)] dark:text-[var(--color-purple-badge-dark-text)] dark:border-[var(--color-purple-badge-dark-border)]',
  neutral: 'bg-[var(--color-neutral-badge-bg)] text-[var(--color-neutral-badge-text)] border-[var(--color-border-subtle-light)] dark:bg-[var(--color-neutral-badge-dark-bg)] dark:text-[var(--color-neutral-badge-dark-text)] dark:border-[var(--color-border-dark)]',
};

export const getAnnouncementStatusColor = (status) => ({
  sent: TONES.success,
  scheduled: TONES.info,
  sending: TONES.info,
  cancelled: TONES.neutral,
  failed: TONES.danger,
}[status] || TONES.neutral);

export const getAnnouncementCategoryColor = (category) => ({
  General: TONES.info,
  Offers: TONES.warning,
  Events: TONES.purple,
  Safety: TONES.danger,
  System: TONES.neutral,
}[category] || TONES.neutral);

export const getOptionLabel = (options, value, t) => {
  const opt = options.find((o) => o.value === value);
  return opt ? t(opt.key) : value;
};

export const getAudienceLabel = (announcement, t) => {
  if (announcement.audience === 'business_customers') {
    return t('announcements.audienceBusinessCustomersOf', {
      name: announcement.business_name || `#${announcement.audience_filter?.business_id ?? '?'}`,
    });
  }
  if (announcement.audience === 'specific_users') {
    return t('announcements.audienceSpecificCount', { count: announcement.user_count ?? 0 });
  }
  return getOptionLabel(AUDIENCE_OPTIONS, announcement.audience, t);
};

export const formatAnnouncementDate = (iso) => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};
