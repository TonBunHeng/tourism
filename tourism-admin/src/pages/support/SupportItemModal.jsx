import { useEffect } from 'react';
import { ChevronDown, HelpCircle, PhoneCall, Info } from 'lucide-react';
import { useLanguage } from '../../i18n';

const TYPE_META = {
  about: { icon: Info },
  faq: { icon: HelpCircle },
  hotline: { icon: PhoneCall },
};

const CATEGORY_SUGGESTIONS = [
  'About Support',
  'Visitor Centers',
  'Passes & Tickets',
  'Culture & Customs',
  'Currency & Payments',
  'Safety & Guides',
  'Emergency',
  'General',
];

export default function SupportItemModal({
  isOpen,
  editingItem,
  formData,
  onChange,
  onClose,
  onSubmit,
  isSaving = false,
}) {
  const { t } = useLanguage();

  useEffect(() => {
    if (!isOpen) return undefined;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = 'unset';
      window.removeEventListener('keydown', onKey);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const activeType = formData.type || 'about';
  const TypeIcon = TYPE_META[activeType]?.icon || Info;
  const showHotlineFields = activeType === 'hotline';
  const showMetaFields = activeType === 'about' || activeType === 'hotline';
  const fieldBaseClass =
    'w-full py-2.5 leading-5 bg-[var(--color-bg-light)] dark:bg-[var(--color-input-dark-bg)] border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)]/70 rounded-md text-sm text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] placeholder-[var(--color-text-muted-light)] focus:outline-none focus:ring-2 focus:ring-[var(--color-input)] transition-all';
  const fieldClass = `${fieldBaseClass} px-3`;

  const handleField = (field, value) => {
    onChange({ ...formData, [field]: value });
  };

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-alert-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] rounded-md max-w-2xl w-full shadow-2xl border border-[var(--color-border-subtle-light)] dark:border-[var(--color-modal-border)] overflow-hidden animate-alert-popup flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-[var(--color-border-subtle-light)] dark:border-[var(--color-modal-border)] bg-[var(--color-surface-hover-light)]/50 dark:bg-[var(--color-surface-hover-dark)]/30 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-md bg-[#003E83]/10 dark:bg-blue-500/10 flex items-center justify-center text-[#003E83] dark:text-blue-400 shrink-0">
              <TypeIcon className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold">
                {editingItem
                  ? t('support.modalEditTitle', 'Edit Help Center Item')
                  : t('support.modalAddTitle', 'Add Help Center Item')}
              </h3>
              <p className="text-xs text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mt-0.5">
                {t('support.modalSubtitle', 'Published live on the public Help Center & Support portal')}
              </p>
            </div>
          </div>
        </div>

        <form onSubmit={onSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
          <div className="p-6 space-y-4 overflow-y-auto flex-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mb-1.5">
                  {t('support.labelSectionType', 'Section Type *')}
                </label>
                <div className="relative">
                  <select
                    value={activeType}
                    onChange={(e) => {
                      const nextType = e.target.value;
                      onChange({
                        ...formData,
                        type: nextType,
                        category:
                          nextType === 'hotline'
                            ? 'Emergency'
                            : nextType === 'about'
                              ? 'About Support'
                              : formData.category || 'Passes & Tickets',
                      });
                    }}
                    className={`appearance-none ${fieldBaseClass} pl-3 pr-9 cursor-pointer`}
                  >
                    <option value="about">{t('support.optionAboutCard', 'About & Guide Card')}</option>
                    <option value="faq">{t('support.optionFaqItem', 'FAQ Question & Answer')}</option>
                    <option value="hotline">{t('support.optionHotlineItem', '24/7 Emergency Hotline')}</option>
                  </select>
                  <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--color-text-muted-light)] dark:text-[var(--color-text-secondary-dark)] pointer-events-none" />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mb-1.5">
                  {t('support.labelCategory', 'Category *')}
                </label>
                <input
                  type="text"
                  list="support-category-options"
                  required
                  value={formData.category || ''}
                  onChange={(e) => handleField('category', e.target.value)}
                  placeholder={t('support.placeholderCategory', 'e.g. About Support, Passes & Tickets')}
                  className={fieldClass}
                />
                <datalist id="support-category-options">
                  {CATEGORY_SUGGESTIONS.map((cat) => (
                    <option key={cat} value={cat} />
                  ))}
                </datalist>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mb-1.5">
                {activeType === 'faq'
                  ? t('support.labelQuestionTitle', 'Question Title *')
                  : t('support.labelTitle', 'Title *')}
              </label>
              <input
                type="text"
                required
                value={formData.title || ''}
                onChange={(e) => handleField('title', e.target.value)}
                placeholder={
                  activeType === 'faq'
                    ? t('support.placeholderTitleFaq', 'e.g. Do I need an Angkor Pass to enter temple grounds?')
                    : activeType === 'hotline'
                      ? t('support.placeholderTitleHotline', 'e.g. Tourist Police Department')
                      : t('support.placeholderTitleAbout', 'e.g. About AngkorVerse Help Center')
                }
                className={fieldClass}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {showMetaFields && (
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mb-1.5">
                    {t('support.labelSubtitleDept', 'Subtitle / Department')}
                  </label>
                  <input
                    type="text"
                    value={formData.subtitle || ''}
                    onChange={(e) => handleField('subtitle', e.target.value)}
                    placeholder={t('support.placeholderSubtitleDept', 'e.g. Ministry of Tourism Digital Desk')}
                    className={fieldClass}
                  />
                </div>
              )}

              <div className={showMetaFields ? '' : 'sm:col-span-2'}>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mb-1.5">
                  {t('support.labelBadgeTag', 'Badge / Tag')}
                </label>
                <input
                  type="text"
                  value={formData.tag || ''}
                  onChange={(e) => handleField('tag', e.target.value)}
                  placeholder={
                    activeType === 'hotline'
                      ? t('support.placeholderTagHotline', 'e.g. 24/7 Rapid Response')
                      : activeType === 'about'
                        ? t('support.placeholderTagAbout', 'e.g. Official Platform')
                        : t('support.placeholderTagFaq', 'e.g. Angkor Pass')
                  }
                  className={fieldClass}
                />
              </div>
            </div>

            {showHotlineFields && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mb-1.5">
                    {t('support.labelDialNumber', 'Short Dial Number')}
                  </label>
                  <input
                    type="text"
                    value={formData.dial_number || ''}
                    onChange={(e) => handleField('dial_number', e.target.value)}
                    placeholder={t('support.placeholderDialNumber', 'e.g. 117')}
                    className={fieldClass}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mb-1.5">
                    {t('support.labelFullNumber', 'Full Copyable Phone Number')}
                  </label>
                  <input
                    type="text"
                    value={formData.full_number || ''}
                    onChange={(e) => handleField('full_number', e.target.value)}
                    placeholder={t('support.placeholderFullNumber', 'e.g. +855 31 322 2117')}
                    className={fieldClass}
                  />
                </div>
              </div>
            )}

            {showMetaFields && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mb-1.5">
                    {t('support.labelServiceHours', 'Service Hours')}
                  </label>
                  <input
                    type="text"
                    value={formData.hours || ''}
                    onChange={(e) => handleField('hours', e.target.value)}
                    placeholder={t('support.placeholderServiceHours', 'e.g. 24/7 Nationwide')}
                    className={fieldClass}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mb-1.5">
                    {t('support.labelLocation', 'Location / Coverage')}
                  </label>
                  <input
                    type="text"
                    value={formData.location || ''}
                    onChange={(e) => handleField('location', e.target.value)}
                    placeholder={t('support.placeholderLocation', 'e.g. Siem Reap & Phnom Penh')}
                    className={fieldClass}
                  />
                </div>
              </div>
            )}

            {showMetaFields && (
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mb-1.5">
                  {t('support.labelImageUrl', 'Image URL (Optional)')}
                </label>
                <input
                  type="url"
                  value={formData.image_url || ''}
                  onChange={(e) => handleField('image_url', e.target.value)}
                  placeholder="https://images.unsplash.com/..."
                  className={fieldClass}
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mb-1.5">
                {activeType === 'faq'
                  ? t('support.labelDetailedAnswer', 'Detailed Answer *')
                  : t('support.labelDescriptionDetails', 'Description / Details *')}
              </label>
              <textarea
                rows={4}
                required
                value={formData.content || ''}
                onChange={(e) => handleField('content', e.target.value)}
                placeholder={t('support.placeholderContent', 'Write clear guidance for travelers...')}
                className={`${fieldClass} resize-y`}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mb-1.5">
                  {t('support.labelDisplayOrder', 'Display Order')}
                </label>
                <input
                  type="number"
                  min={0}
                  max={9999}
                  value={formData.sort_order ?? 0}
                  onChange={(e) => handleField('sort_order', Number(e.target.value) || 0)}
                  className={fieldClass}
                />
              </div>

              <label className="flex items-center gap-2.5 pt-5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={formData.is_active !== false}
                  onChange={(e) => handleField('is_active', e.target.checked)}
                  className="w-4 h-4 accent-[#003E83] rounded cursor-pointer"
                />
                <span className="text-sm font-medium">
                  {t('support.labelIsActive', 'Active & visible on tourist Help Center')}
                </span>
              </label>
            </div>
          </div>

          <div className="flex items-center gap-2.5 px-6 py-4 border-t border-[var(--color-border-subtle-light)] dark:border-[var(--color-modal-border)] bg-[var(--color-surface-hover-light)]/40 dark:bg-[var(--color-surface-hover-dark)]/20 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 px-4 rounded-md border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] hover:bg-[var(--color-surface-hover-light)] dark:hover:bg-[var(--color-surface-hover-dark)] font-medium text-sm transition-colors text-center cursor-pointer"
            >
              {t('support.btnCancel', 'Cancel')}
            </button>
            <button
              type="submit"
              disabled={isSaving || !formData.title?.trim() || !formData.category?.trim() || !formData.content?.trim()}
              className="flex-1 py-2.5 px-4 rounded-md bg-[#003E83] hover:bg-[#002e62] active:scale-[0.98] text-white font-medium text-sm transition-all disabled:opacity-50 disabled:cursor-not-allowed text-center cursor-pointer shadow-xs"
            >
              {isSaving
                ? t('support.btnSaving', 'Saving...')
                : editingItem
                  ? t('support.btnUpdateItem', 'Update Item')
                  : t('support.btnCreateItem', 'Create Item')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
