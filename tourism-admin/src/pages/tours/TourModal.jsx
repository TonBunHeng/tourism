import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, RefreshCw, Upload, Trash2, Image as ImageIcon, Plus, Check } from 'lucide-react';
import uploadService from '../../services/uploadService';
import { validateImageFile } from '../../utils/fileValidation';
import { useLanguage } from '../../i18n';

const DESTINATIONS = [
  'Siem Reap',
  'Phnom Penh',
  'Battambang',
  'Kampot & Kep',
  'Preah Sihanouk',
  'Koh Kong',
  'Mondulkiri',
  'Ratanakiri',
  'Preah Vihear',
  'Kratie'
];

const TOUR_CATEGORIES = [
  'Cultural & Heritage',
  'Eco Tourism & Nature',
  'Adventure & Trekking',
  'Culinary & Food Tour',
  'Beach & Island Excursion',
  'Historical & War History',
  'Religious & Spiritual'
];

const categoryKeyMap = {
  'Cultural & Heritage': 'catCultural',
  'Eco Tourism & Nature': 'catEco',
  'Adventure & Trekking': 'catAdventure',
  'Culinary & Food Tour': 'catCulinary',
  'Beach & Island Excursion': 'catBeach',
  'Historical & War History': 'catHistorical',
  'Religious & Spiritual': 'catReligious',
};

export default function TourModal({
  isOpen,
  onClose,
  editingTour = null,
  onSubmit
}) {
  const { t } = useLanguage();

  const [formData, setFormData] = useState({
    title: '',
    destination: 'Siem Reap',
    category: 'Cultural & Heritage',
    duration: '1 Full Day',
    price_per_person: '60',
    max_travelers: '12',
    cover_image: '',
    description: '',
    status: 'active'
  });

  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [fileValidationError, setFileValidationError] = useState('');
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (editingTour) {
      setFormData({
        title: editingTour.title || '',
        destination: editingTour.destination || editingTour.province || '',
        category: editingTour.category || '',
        duration: editingTour.duration || '',
        price_per_person: String(editingTour.price_per_person ?? editingTour.price ?? ''),
        max_travelers: String(editingTour.max_travelers ?? ''),
        cover_image: editingTour.cover_image || editingTour.image_url || editingTour.image || '',
        description: editingTour.description || '',
        status: editingTour.status || 'active'
      });
    } else {
      setFormData({
        title: '',
        destination: 'Siem Reap',
        category: 'Cultural & Heritage',
        duration: '1 Full Day',
        price_per_person: '60',
        max_travelers: '12',
        cover_image: '',
        description: '',
        status: 'active'
      });
    }
    setErrors({});
    setFileValidationError('');
  }, [editingTour, isOpen]);

  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
      const handleKeyDown = (e) => {
        if (e.key === 'Escape') onClose?.();
      };
      window.addEventListener('keydown', handleKeyDown);
      return () => {
        document.body.style.overflow = 'unset';
        window.removeEventListener('keydown', handleKeyDown);
      };
    } else {
      document.body.style.overflow = 'unset';
    }
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleChange = (field, val) => {
    setFormData(prev => ({ ...prev, [field]: val }));
    if (errors[field]) {
      setErrors(prev => ({ ...prev, [field]: null }));
    }
  };

  const handleCoverImageChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileValidationError('');
    const validation = validateImageFile(file);
    if (!validation.valid) {
      setFileValidationError(validation.error);
      if (e.target) e.target.value = '';
      return;
    }

    setIsUploadingImage(true);
    try {
      const reader = new FileReader();
      reader.onload = (event) => {
        handleChange('cover_image', event.target.result);
      };
      reader.readAsDataURL(file);

      const res = await uploadService.uploadFile(file, 'tours');
      if (res?.success && res.data?.url) {
        handleChange('cover_image', res.data.url);
      }
    } catch (err) {
      console.warn('Tour cover image upload fallback to local preview:', err);
    } finally {
      setIsUploadingImage(false);
      if (e.target) e.target.value = '';
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const newErrors = {};
    if (!formData.title.trim()) newErrors.title = t('tours.titleRequired', 'Tour title is required');
    if (!formData.price_per_person || Number(formData.price_per_person) <= 0) {
      newErrors.price_per_person = t('tours.priceRequired', 'Valid price per person is required');
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    setIsSubmitting(true);
    try {
      await onSubmit({
        ...formData,
        price_per_person: Number(formData.price_per_person),
        price: Number(formData.price_per_person),
        ...(formData.max_travelers !== '' ? { max_travelers: Number(formData.max_travelers) } : {}),
        image_url: formData.cover_image
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-[var(--color-modal-overlay)] backdrop-blur-xs p-4 animate-alert-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] rounded-md shadow-2xl max-w-xl w-full max-h-[90vh] flex flex-col relative border border-[var(--color-border-subtle-light)] dark:border-[var(--color-modal-border)] animate-alert-popup overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-6 border-b border-[var(--color-border-subtle-light)] dark:border-[var(--color-modal-border)] bg-[var(--color-surface-hover-light)]/50 dark:bg-[var(--color-surface-hover-dark)]/30 shrink-0">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg md:text-xl font-bold text-[var(--color-text-primary-light)] dark:text-[var(--color-white)]">
                {editingTour ? t('tours.editModalTitle', 'Edit Tour Package') : t('tours.createModalTitle', 'Create New Tour Package')}
              </h2>
              <p className="text-xs text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mt-0.5">
                {t('tours.modalSubtitle', 'Set package itinerary, pricing, duration, and group capacity')}
              </p>
            </div>
          </div>
        </div>

        {/* Scrollable Form Body */}
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
          <div className="p-6 overflow-y-auto space-y-4 flex-1">
            {/* Tour Cover Image */}
            <div>
              <label className="block text-xs font-semibold text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mb-1.5">
                {t('tours.coverImage', 'Cover Image')}
              </label>
              <div className="flex items-center gap-3">
                <div className="w-14 h-14 rounded-md overflow-hidden border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] bg-[#003E83]/10 dark:bg-blue-500/10 flex items-center justify-center shrink-0">
                  {formData.cover_image ? (
                    <img
                      src={formData.cover_image}
                      alt={formData.title || 'Tour cover'}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <ImageIcon className="w-5 h-5 text-[#003E83] dark:text-blue-400" />
                  )}
                </div>
                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={isUploadingImage}
                      className="px-3 py-1.5 border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] rounded-md hover:bg-[var(--color-surface-hover-light)] dark:hover:bg-[var(--color-surface-hover-dark)] text-xs font-medium text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <Upload className={`w-3.5 h-3.5 ${isUploadingImage ? 'animate-spin' : ''}`} />
                      <span>
                        {isUploadingImage
                          ? t('common.uploading', 'Uploading...')
                          : t('tours.changePhoto', 'Change Photo')}
                      </span>
                    </button>
                    {formData.cover_image && (
                      <button
                        type="button"
                        onClick={() => handleChange('cover_image', '')}
                        className="px-2.5 py-1.5 rounded-md text-xs font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 inline-flex items-center gap-1 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{t('tours.removePhoto', 'Remove')}</span>
                      </button>
                    )}
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      onChange={handleCoverImageChange}
                      className="hidden"
                    />
                  </div>
                  <input
                    type="text"
                    value={formData.cover_image}
                    onChange={(e) => handleChange('cover_image', e.target.value)}
                    placeholder={t('tours.photoUrlPlaceholder', 'Paste image URL (https://...) or upload photo')}
                    className="w-full px-3 py-1.5 border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-input)] focus:border-transparent bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] text-xs"
                  />
                  {fileValidationError && (
                    <p className="text-[11px] text-rose-500">{fileValidationError}</p>
                  )}
                </div>
              </div>
            </div>

            {/* Tour Title */}
            <div>
              <label className="block text-xs font-semibold text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mb-1.5">
                {t('tours.packageTitle', 'Package Title')} <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={formData.title}
                onChange={(e) => handleChange('title', e.target.value)}
                placeholder={t('tours.titlePlaceholder', 'e.g. Angkor Sunrise & Floating Village Day Tour')}
                className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-input)] focus:border-transparent bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] text-sm ${
                  errors.title ? 'border-rose-400 ring-rose-200' : 'border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)]'
                }`}
              />
              {errors.title && <p className="text-[11px] text-rose-500 mt-1">{errors.title}</p>}
            </div>

            {/* Destination & Category */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mb-1.5">
                  {t('tours.primaryDestination', 'Primary Destination')} <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <select
                    value={formData.destination}
                    onChange={(e) => handleChange('destination', e.target.value)}
                    className="appearance-none w-full px-3 pr-9 py-2 border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-input)] focus:border-transparent bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] text-sm cursor-pointer"
                  >
                    {DESTINATIONS.map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                  <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mb-1.5">
                  {t('tours.tourCategory', 'Tour Category')} <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <select
                    value={formData.category}
                    onChange={(e) => handleChange('category', e.target.value)}
                    className="appearance-none w-full px-3 pr-9 py-2 border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-input)] focus:border-transparent bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] text-sm cursor-pointer"
                  >
                    {TOUR_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {t(`tours.${categoryKeyMap[c] || c}`, c)}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                </div>
              </div>
            </div>

            {/* Duration & Price Per Person */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mb-1.5">
                  {t('tours.duration', 'Duration (e.g. 1 Day, 3 Days)')} <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={formData.duration}
                  onChange={(e) => handleChange('duration', e.target.value)}
                  placeholder={t('tours.durationPlaceholder', '1 Full Day or 3 Days / 2 Nights')}
                  className="w-full px-3 py-2 border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-input)] focus:border-transparent bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mb-1.5">
                  {t('tours.pricePerPerson', 'Price / Person (USD)')} <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  min="1"
                  value={formData.price_per_person}
                  onChange={(e) => handleChange('price_per_person', e.target.value)}
                  placeholder={t('tours.pricePlaceholder', '60')}
                  className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-input)] focus:border-transparent bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] text-sm ${
                    errors.price_per_person ? 'border-rose-400' : 'border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)]'
                  }`}
                />
                {errors.price_per_person && <p className="text-[11px] text-rose-500 mt-1">{errors.price_per_person}</p>}
              </div>
            </div>

            {/* Max Group Size & Status */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mb-1.5">
                  {t('tours.maxTravelers', 'Max Travelers (Group Size)')}
                </label>
                <input
                  type="number"
                  min="1"
                  value={formData.max_travelers}
                  onChange={(e) => handleChange('max_travelers', e.target.value)}
                  placeholder={t('tours.maxTravelersPlaceholder', '12')}
                  className="w-full px-3 py-2 border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-input)] focus:border-transparent bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mb-1.5">
                  {t('tours.publishStatus', 'Publish Status')}
                </label>
                <div className="relative">
                  <select
                    value={formData.status}
                    onChange={(e) => handleChange('status', e.target.value)}
                    className="appearance-none w-full px-3 pr-9 py-2 border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-input)] focus:border-transparent bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] text-sm cursor-pointer"
                  >
                    <option value="active">{t('tours.statusActivePublished', 'Active & Published')}</option>
                    <option value="draft">{t('tours.statusDraftUnlisted', 'Draft (Unlisted)')}</option>
                  </select>
                  <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                </div>
              </div>
            </div>

            {/* Description */}
            <div>
              <label className="block text-xs font-semibold text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mb-1.5">
                {t('tours.descriptionHighlights', 'Description & Itinerary Highlights')}
              </label>
              <textarea
                rows={3}
                value={formData.description}
                onChange={(e) => handleChange('description', e.target.value)}
                placeholder={t('tours.descPlaceholder', 'Detailed itinerary breakdown, inclusions (water, transport, guide), and departure highlights...')}
                className="w-full px-3 py-2 border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-input)] focus:border-transparent bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] text-sm resize-none"
              />
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2.5 px-6 py-4 border-t border-[var(--color-border-subtle-light)] dark:border-[var(--color-modal-border)] bg-[var(--color-surface-hover-light)]/40 dark:bg-[var(--color-surface-hover-dark)]/20 shrink-0">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="flex-1 py-2.5 px-4 rounded-md border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] hover:bg-[var(--color-surface-hover-light)] dark:hover:bg-[var(--color-surface-hover-dark)] font-medium text-sm transition-colors text-center cursor-pointer disabled:opacity-50"
            >
              {t('common.cancel', 'Cancel')}
            </button>
            <button
              type="submit"
              disabled={isSubmitting || isUploadingImage}
              className="flex-1 py-2.5 px-4 rounded-md bg-[#003E83] hover:bg-[#002e62] active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium text-sm transition-all text-center cursor-pointer shadow-xs flex items-center justify-center gap-1.5"
            >
              {isSubmitting ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>{t('common.saving', 'Saving...')}</span>
                </>
              ) : editingTour ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>{t('tours.saveChangesBtn', 'Save Changes')}</span>
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" />
                  <span>{t('tours.createPackageBtn', 'Create Package')}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
