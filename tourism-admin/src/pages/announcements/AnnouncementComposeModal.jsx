import { useState, useEffect, useRef } from 'react';
import {
  Megaphone, X, Search, Loader2, Users, Mail, Clock, Send, CalendarClock,
  ChevronDown, Layers, Tag, Type, FileText, Link2, AlertCircle, Building2,
} from 'lucide-react';
import { useLanguage } from '../../i18n';
import { useAlert } from '../../context/AlertContext';
import announcementService, { getAnnouncementError } from '../../services/announcementService';
import { AUDIENCE_OPTIONS, CATEGORY_OPTIONS } from './announcementOptions';

const TITLE_MAX = 150;
const MESSAGE_MAX = 2000;

const EMPTY_FORM = {
  audience: 'tourists',
  business: null, // { id, name }
  users: [], // [{ id, name, email }]
  category: 'General',
  title: '',
  message: '',
  link: '',
  sendEmail: false,
  when: 'now',
  scheduledAt: '',
};

// Shared form styles (same as the Events / Places modals).
const LABEL = 'block text-xs font-semibold uppercase tracking-wider text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mb-1.5';
const INPUT = 'w-full bg-[var(--color-bg-light)] dark:bg-[var(--color-input-dark-bg)] border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)]/70 rounded-md text-sm text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] placeholder-[var(--color-text-muted-light)] focus:outline-none focus:ring-2 focus:ring-[var(--color-input)] transition-all';
const INPUT_ICON = `${INPUT} pl-9 pr-4 py-2.5`;
const SELECT_ICON = `${INPUT} appearance-none pl-9 pr-9 py-2.5 cursor-pointer`;
const FIELD_ICON = 'absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none';
const CHEVRON = 'absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none';
const HELP = 'text-[11px] text-[var(--color-text-muted-light)] dark:text-[var(--color-text-secondary-dark)] mt-1';
const ERROR = 'text-xs text-red-500 font-medium mt-1';

// Minimum value for <input type="datetime-local">, in local time.
const localNowString = () => {
  const d = new Date(Date.now() + 60 * 1000);
  d.setSeconds(0, 0);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/**
 * Search box with a dropdown of results, for picking a business or users.
 */
function LookupPicker({ type, placeholder, onPick, excludeIds = [] }) {
  const { t } = useLanguage();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const boxRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await announcementService.lookup(type, query.trim());
        if (!cancelled) setResults(Array.isArray(res?.data) ? res.data : []);
      } catch {
        if (!cancelled) setResults([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, open, type]);

  useEffect(() => {
    const handleClick = (e) => {
      if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const visible = results.filter((r) => !excludeIds.includes(r.id));

  return (
    <div className="relative" ref={boxRef}>
      <Search className={FIELD_ICON} />
      <input
        type="text"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onFocus={() => setOpen(true)}
        placeholder={placeholder}
        className={INPUT_ICON}
      />
      {open && (
        <div className="absolute z-10 mt-1 w-full max-h-56 overflow-y-auto bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] rounded-md shadow-lg">
          {loading ? (
            <div className="px-3 py-2.5 text-xs text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] flex items-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            </div>
          ) : visible.length === 0 ? (
            <div className="px-3 py-2.5 text-xs text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)]">{t('announcements.noResults')}</div>
          ) : (
            visible.map((item) => (
              <button
                type="button"
                key={item.id}
                onClick={() => {
                  onPick(item);
                  setQuery('');
                  setOpen(type === 'user');
                }}
                className="w-full text-left px-3 py-2 hover:bg-[var(--color-surface-hover-light)] dark:hover:bg-[var(--color-surface-hover-dark)] cursor-pointer"
              >
                <p className="text-sm text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] truncate">{item.name}</p>
                {item.email && <p className="text-[11px] text-[var(--color-text-muted-light)] dark:text-[var(--color-text-secondary-dark)] truncate">{item.email}</p>}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Mount only while open (the parent renders it conditionally), so every
 * compose starts from an empty form.
 */
export default function AnnouncementComposeModal({ onClose, onCreated }) {
  const { t } = useLanguage();
  const { showConfirm } = useAlert();
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  // { key, data } — data is only shown while key matches the current audience
  const [previewResult, setPreviewResult] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  useEffect(() => {
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !submitting) onClose?.();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = 'unset';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose, submitting]);

  const audiencePayload = () => {
    const payload = { audience: form.audience, category: form.category };
    if (form.audience === 'business_customers') payload.business_id = form.business?.id;
    if (form.audience === 'specific_users') payload.user_ids = form.users.map((u) => u.id);
    return payload;
  };

  const audienceReady =
    (form.audience !== 'business_customers' || form.business) &&
    (form.audience !== 'specific_users' || form.users.length > 0);

  // Live recipient count whenever the audience or category changes.
  const previewKey = audienceReady
    ? [form.audience, form.category, form.business?.id ?? '', form.users.map((u) => u.id).join(',')].join('|')
    : null;
  useEffect(() => {
    if (!previewKey) return undefined;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const res = await announcementService.previewAudience(audiencePayload());
        if (!cancelled) setPreviewResult({ key: previewKey, data: res?.data || null });
      } catch {
        if (!cancelled) setPreviewResult({ key: previewKey, data: null });
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // audiencePayload() is derived from the same fields as previewKey
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewKey]);

  const previewLoading = Boolean(previewKey) && previewResult?.key !== previewKey;
  const preview = !previewLoading && previewResult?.key === previewKey ? previewResult.data : null;

  const update = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: undefined }));
    if (submitError) setSubmitError('');
  };

  const validate = () => {
    const next = {};
    if (!form.title.trim()) next.title = t('announcements.errTitle');
    if (!form.message.trim()) next.message = t('announcements.errMessage');
    if (form.audience === 'business_customers' && !form.business) next.business = t('announcements.errBusiness');
    if (form.audience === 'specific_users' && form.users.length === 0) next.users = t('announcements.errUsers');
    if (form.when === 'later') {
      const when = form.scheduledAt ? new Date(form.scheduledAt) : null;
      if (!when || Number.isNaN(when.getTime()) || when.getTime() <= Date.now()) {
        next.scheduledAt = t('announcements.errSchedule');
      }
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const deliverable = preview?.deliverable ?? 0;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting || !validate()) return;

    const isScheduled = form.when === 'later';
    if (!isScheduled) {
      const confirmed = await showConfirm({
        type: 'warning',
        title: t('announcements.confirmSendTitle'),
        message: t('announcements.confirmSendMsg', { title: form.title.trim(), count: deliverable }),
        confirmText: t('announcements.confirmSendBtn'),
        cancelText: t('common.cancel', 'Cancel'),
      });
      if (!confirmed) return;
    }

    setSubmitting(true);
    setSubmitError('');
    try {
      const payload = {
        ...audiencePayload(),
        title: form.title.trim(),
        message: form.message.trim(),
        link: form.link.trim() || null,
        send_email: form.sendEmail,
        scheduled_at: isScheduled ? new Date(form.scheduledAt).toISOString() : null,
      };
      const res = await announcementService.createAnnouncement(payload);
      onCreated?.(res?.data);
      onClose?.();
    } catch (err) {
      setSubmitError(getAnnouncementError(err, t('announcements.sendFailed')));
    } finally {
      setSubmitting(false);
    }
  };

  const isSafety = form.category === 'Safety';

  const chip = 'inline-flex items-center gap-1 pl-2.5 pr-1 py-0.5 rounded-md bg-[var(--color-surface-hover-light)] dark:bg-[var(--color-surface-hover-dark)] border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] text-xs text-[var(--color-text-primary-light)] dark:text-[var(--color-white)]';
  const chipRemove = 'p-0.5 rounded-md text-gray-400 hover:text-gray-700 dark:hover:text-zinc-100 cursor-pointer';

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-alert-backdrop"
      onClick={() => !submitting && onClose?.()}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] rounded-md max-w-lg w-full shadow-2xl border border-[var(--color-border-subtle-light)] dark:border-[var(--color-modal-border)] overflow-hidden animate-alert-popup flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-[var(--color-border-subtle-light)] dark:border-[var(--color-modal-border)] bg-[var(--color-surface-hover-light)]/50 dark:bg-[var(--color-surface-hover-dark)]/30 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-md bg-[#003E83]/10 text-[#003E83] dark:bg-blue-500/10 dark:text-blue-400 flex items-center justify-center shrink-0">
              <Megaphone className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[var(--color-text-primary-light)] dark:text-[var(--color-white)]">
                {t('announcements.composeTitle', 'New Announcement')}
              </h3>
              <p className="text-xs text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mt-0.5">
                {t('announcements.composeSubtitle')}
              </p>
            </div>
          </div>
        </div>

        {/* Modal Form */}
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
          <div className="p-6 space-y-4 overflow-y-auto flex-1">
            {submitError && (
              <div className="p-3 rounded-md bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 flex items-center gap-2 text-xs text-red-700 dark:text-red-400 font-medium">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{submitError}</span>
              </div>
            )}

            {/* Audience & Category */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={LABEL}>{t('announcements.fieldAudience', 'Audience')} *</label>
                <div className="relative">
                  <Users className={FIELD_ICON} />
                  <select value={form.audience} onChange={(e) => update('audience', e.target.value)} className={SELECT_ICON}>
                    {AUDIENCE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>{t(opt.key)}</option>
                    ))}
                  </select>
                  <ChevronDown className={CHEVRON} />
                </div>
              </div>
              <div>
                <label className={LABEL}>{t('announcements.fieldCategory', 'Category')} *</label>
                <div className="relative">
                  <Layers className={FIELD_ICON} />
                  <select value={form.category} onChange={(e) => update('category', e.target.value)} className={SELECT_ICON}>
                    {CATEGORY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>{t(opt.key)}</option>
                    ))}
                  </select>
                  <ChevronDown className={CHEVRON} />
                </div>
              </div>
            </div>
            <p className={`${HELP} -mt-2`}>
              {isSafety ? t('announcements.fieldCategoryHelpSafety') : t('announcements.fieldCategoryHelp')}
            </p>

            {form.audience === 'business_customers' && (
              <div>
                <label className={LABEL}>{t('announcements.fieldBusiness', 'Business')} *</label>
                {form.business ? (
                  <div className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-md border border-[var(--color-info-border)] dark:border-[var(--color-info-dark-border)] bg-[var(--color-info-bg)] dark:bg-[var(--color-info-dark-bg)]">
                    <span className="flex items-center gap-2 text-sm font-medium text-[var(--color-info-text)] dark:text-[var(--color-info-dark-text)] truncate">
                      <Building2 className="w-4 h-4 shrink-0" />
                      {form.business.name}
                    </span>
                    <button type="button" onClick={() => update('business', null)} className={chipRemove}>
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <LookupPicker
                    type="business"
                    placeholder={t('announcements.fieldBusinessPlaceholder')}
                    onPick={(b) => update('business', { id: b.id, name: b.name })}
                  />
                )}
                <p className={HELP}>{t('announcements.fieldBusinessHelp')}</p>
                {errors.business && <p className={ERROR}>{errors.business}</p>}
              </div>
            )}

            {form.audience === 'specific_users' && (
              <div>
                <label className={LABEL}>{t('announcements.fieldUsers', 'Users')} *</label>
                <LookupPicker
                  type="user"
                  placeholder={t('announcements.fieldUsersPlaceholder')}
                  excludeIds={form.users.map((u) => u.id)}
                  onPick={(u) => update('users', [...form.users, { id: u.id, name: u.name, email: u.email }])}
                />
                {form.users.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {form.users.map((u) => (
                      <span key={u.id} className={chip}>
                        {u.name}
                        <button type="button" onClick={() => update('users', form.users.filter((x) => x.id !== u.id))} className={chipRemove}>
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
                {errors.users && <p className={ERROR}>{errors.users}</p>}
              </div>
            )}

            {/* Title */}
            <div>
              <label className={LABEL}>{t('announcements.fieldTitle', 'Title')} *</label>
              <div className="relative">
                <Type className={FIELD_ICON} />
                <input
                  type="text"
                  value={form.title}
                  maxLength={TITLE_MAX}
                  onChange={(e) => update('title', e.target.value)}
                  placeholder={t('announcements.fieldTitlePlaceholder')}
                  className={INPUT_ICON}
                />
              </div>
              <div className="flex justify-between">
                {errors.title ? <p className={ERROR}>{errors.title}</p> : <span />}
                <span className={HELP}>{form.title.length}/{TITLE_MAX}</span>
              </div>
            </div>

            {/* Message */}
            <div>
              <label className={LABEL}>{t('announcements.fieldMessage', 'Message')} *</label>
              <div className="relative">
                <FileText className="absolute left-3 top-3 w-4 h-4 text-gray-400 pointer-events-none" />
                <textarea
                  rows={4}
                  value={form.message}
                  maxLength={MESSAGE_MAX}
                  onChange={(e) => update('message', e.target.value)}
                  placeholder={t('announcements.fieldMessagePlaceholder')}
                  className={`${INPUT} pl-9 pr-4 py-2.5 resize-none`}
                />
              </div>
              <div className="flex justify-between">
                {errors.message ? <p className={ERROR}>{errors.message}</p> : <span />}
                <span className={HELP}>{form.message.length}/{MESSAGE_MAX}</span>
              </div>
            </div>

            {/* Link */}
            <div>
              <label className={LABEL}>{t('announcements.fieldLink', 'Link (optional)')}</label>
              <div className="relative">
                <Link2 className={FIELD_ICON} />
                <input
                  type="text"
                  value={form.link}
                  maxLength={255}
                  onChange={(e) => update('link', e.target.value)}
                  placeholder={t('announcements.fieldLinkPlaceholder')}
                  className={INPUT_ICON}
                />
              </div>
              <p className={HELP}>{t('announcements.fieldLinkHelp')}</p>
            </div>

            {/* When */}
            <div>
              <label className={LABEL}>{t('announcements.fieldWhen', 'When')}</label>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { value: 'now', icon: Send, label: t('announcements.whenNow') },
                  { value: 'later', icon: CalendarClock, label: t('announcements.whenLater') },
                ].map(({ value, icon: Icon, label }) => (
                  <button
                    type="button"
                    key={value}
                    onClick={() => update('when', value)}
                    className={`flex items-center justify-center gap-2 py-2.5 rounded-md border text-sm font-medium cursor-pointer transition-colors ${
                      form.when === value
                        ? 'border-[var(--color-info-border)] bg-[var(--color-info-bg)] text-[var(--color-info-text)] dark:border-[var(--color-info-dark-border)] dark:bg-[var(--color-info-dark-bg)] dark:text-[var(--color-info-dark-text)]'
                        : 'border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] hover:bg-[var(--color-surface-hover-light)] dark:hover:bg-[var(--color-surface-hover-dark)]'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {label}
                  </button>
                ))}
              </div>
              {form.when === 'later' && (
                <div className="mt-3">
                  <label className={LABEL}>{t('announcements.fieldScheduleAt', 'Send at')}</label>
                  <div className="relative">
                    <Clock className={FIELD_ICON} />
                    <input
                      type="datetime-local"
                      value={form.scheduledAt}
                      min={localNowString()}
                      onChange={(e) => update('scheduledAt', e.target.value)}
                      className={INPUT_ICON}
                    />
                  </div>
                  {errors.scheduledAt && <p className={ERROR}>{errors.scheduledAt}</p>}
                </div>
              )}
            </div>

            {/* Email copy */}
            <label className="flex items-start gap-3 p-3.5 rounded-md border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] bg-[var(--color-surface-hover-light)] dark:bg-[var(--color-surface-hover-dark)]/50 cursor-pointer">
              <input
                type="checkbox"
                checked={form.sendEmail}
                onChange={(e) => update('sendEmail', e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-[#003E83] cursor-pointer"
              />
              <span>
                <span className="flex items-center gap-1.5 text-sm font-medium text-[var(--color-text-primary-light)] dark:text-[var(--color-white)]">
                  <Mail className="w-4 h-4 text-gray-400" />
                  {t('announcements.fieldEmail')}
                </span>
                <span className={`${HELP} block`}>{t('announcements.fieldEmailHelp')}</span>
              </span>
            </label>

            {/* Reach preview */}
            <div
              className="p-3 rounded-md border border-[var(--color-info-border)] dark:border-[var(--color-info-dark-border)] bg-[var(--color-info-bg)] dark:bg-[var(--color-info-dark-bg)] flex items-start gap-2 text-xs text-[var(--color-info-text)] dark:text-[var(--color-info-dark-text)]"
              aria-live="polite"
            >
              <Tag className="w-4 h-4 shrink-0 mt-px" />
              {!audienceReady ? (
                <span>—</span>
              ) : previewLoading ? (
                <span className="flex items-center gap-1.5">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  {t('announcements.previewCounting')}
                </span>
              ) : preview && preview.deliverable === 0 ? (
                <span className="font-semibold">{t('announcements.previewNone')}</span>
              ) : preview ? (
                <span>
                  <span className="font-semibold">{t('announcements.previewReach', { count: preview.deliverable })}</span>
                  {preview.opted_out > 0 && <> · {t('announcements.previewOptedOut', { count: preview.opted_out })}</>}
                  {form.sendEmail && <> · {t('announcements.previewEmails', { count: preview.with_email })}</>}
                </span>
              ) : null}
            </div>
          </div>

          {/* Modal Footer */}
          <div className="flex items-center gap-2.5 px-6 py-4 border-t border-[var(--color-border-subtle-light)] dark:border-[var(--color-modal-border)] bg-[var(--color-surface-hover-light)]/40 dark:bg-[var(--color-surface-hover-dark)]/20 shrink-0">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="flex-1 py-2.5 px-4 rounded-md border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] hover:bg-[var(--color-surface-hover-light)] dark:hover:bg-[var(--color-surface-hover-dark)] font-medium text-sm transition-colors text-center cursor-pointer"
            >
              {t('common.cancel', 'Cancel')}
            </button>
            <button
              type="submit"
              disabled={submitting || !audienceReady || previewLoading || (preview !== null && preview.deliverable === 0)}
              className="flex-1 py-2.5 px-4 rounded-md bg-[#003E83] hover:bg-[#002e62] active:scale-[0.98] text-white font-medium text-sm transition-all text-center cursor-pointer shadow-xs disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-1.5"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{t('announcements.submitting')}</span>
                </>
              ) : form.when === 'later' ? (
                <>
                  <Clock className="w-4 h-4" />
                  <span>{t('announcements.submitSchedule')}</span>
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  <span>{t('announcements.submitSend', { count: deliverable })}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
