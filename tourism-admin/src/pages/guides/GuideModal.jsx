import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, RefreshCw, Upload, Trash2, Image as ImageIcon, Plus, Check } from 'lucide-react';
import uploadService from '../../services/uploadService';
import { validateImageFile } from '../../utils/fileValidation';
import { useLanguage } from '../../i18n';

const CAMBODIA_PROVINCES = [
  'Siem Reap & Angkor',
  'Phnom Penh',
  'Battambang',
  'Kampot & Kep',
  'Preah Sihanouk',
  'Koh Kong',
  'Mondulkiri',
  'Ratanakiri',
  'Preah Vihear',
  'Kratie',
  'Pursat',
  'Kampong Cham'
];

const PROVINCE_KEYS = {
  'Siem Reap & Angkor': 'provSiemReap',
  'Siem Reap': 'provSiemReap',
  'Phnom Penh': 'provPhnomPenh',
  'Battambang': 'provBattambang',
  'Kampot & Kep': 'provKampotKep',
  'Kampot': 'provKampotKep',
  'Kep': 'provKampotKep',
  'Preah Sihanouk': 'provSihanouk',
  'Sihanoukville': 'provSihanouk',
  'Koh Kong': 'provKohKong',
  'Mondulkiri': 'provMondulkiri',
  'Ratanakiri': 'provRatanakiri',
  'Preah Vihear': 'provPreahVihear',
  'Kratie': 'provKratie',
  'Pursat': 'provPursat',
  'Kampong Cham': 'provKampongCham'
};

export default function GuideModal({
  isOpen,
  onClose,
  editingGuide = null,
  onSubmit
}) {
  const { t } = useLanguage();

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    license_no: '',
    province: 'Siem Reap & Angkor',
    languages: 'Khmer, English',
    daily_rate: '45',
    experience_years: '5',
    specialties: '',
    avatar: '',
    status: 'Active'
  });

  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [fileValidationError, setFileValidationError] = useState('');
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (editingGuide) {
      setFormData({
        name: editingGuide.name || '',
        email: editingGuide.email || '',
        phone: editingGuide.phone || '',
        license_no: editingGuide.license_no || '',
        province: editingGuide.province || editingGuide.location || 'Siem Reap & Angkor',
        languages: Array.isArray(editingGuide.languages)
          ? editingGuide.languages.join(', ')
          : (editingGuide.languages || 'Khmer, English'),
        daily_rate: String(editingGuide.daily_rate ?? '45'),
        experience_years: String(editingGuide.experience_years ?? '5'),
        specialties: editingGuide.specialties || editingGuide.bio || '',
        avatar: editingGuide.avatar || editingGuide.photo || editingGuide.image_url || '',
        status: editingGuide.status === 'verified' || editingGuide.status === 'Active' ? 'Active' : 'Inactive'
      });
    } else {
      setFormData({
        name: '',
        email: '',
        phone: '',
        license_no: 'MOT-SR-2026-',
        province: 'Siem Reap & Angkor',
        languages: 'Khmer, English',
        daily_rate: '45',
        experience_years: '5',
        specialties: '',
        avatar: '',
        status: 'Active'
      });
    }
    setErrors({});
    setFileValidationError('');
  }, [editingGuide, isOpen]);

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
    }
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleChange = (field, val) => {
    setFormData(prev => ({ ...prev, [field]: val }));
    if (errors[field]) {
      setErrors(prev => ({ ...prev, [field]: null }));
    }
  };

  const handleAvatarChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileValidationError('');
    const validation = validateImageFile(file);
    if (!validation.valid) {
      setFileValidationError(validation.error);
      if (e.target) e.target.value = '';
      return;
    }

    setIsUploadingAvatar(true);
    try {
      const reader = new FileReader();
      reader.onload = (event) => {
        handleChange('avatar', event.target.result);
      };
      reader.readAsDataURL(file);

      const res = await uploadService.uploadFile(file, 'guides');
      if (res?.success && res.data?.url) {
        handleChange('avatar', res.data.url);
      }
    } catch (err) {
      console.warn('Guide avatar upload fallback to local preview:', err);
    } finally {
      setIsUploadingAvatar(false);
      if (e.target) e.target.value = '';
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const newErrors = {};
    if (!formData.name.trim()) {
      newErrors.name = t('guides.nameRequired', 'Full name is required');
    }
    if (!formData.email.trim()) {
      newErrors.email = t('guides.emailRequired', 'Email address is required');
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim())) {
      newErrors.email = t('guides.emailInvalid', 'Please enter a valid email address');
    }
    if (!formData.license_no.trim()) {
      newErrors.license_no = t('guides.licenseRequired', 'MoT License number is required');
    }
    if (!formData.daily_rate || Number(formData.daily_rate) <= 0) {
      newErrors.daily_rate = t('guides.rateRequired', 'Valid daily rate is required');
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    setIsSubmitting(true);
    try {
      const parsedLangs = formData.languages.split(',').map(l => l.trim()).filter(Boolean);
      const parsedExp = formData.experience_years === '' ? 0 : Number(formData.experience_years);
      await onSubmit({
        ...formData,
        languages: parsedLangs,
        daily_rate: Number(formData.daily_rate) || 45,
        experience_years: Number.isNaN(parsedExp) ? 0 : parsedExp,
        location: formData.province
      });
    } catch {
      // Error popup handled by parent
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
                {editingGuide
                  ? t('guides.modalEditTitle', 'Edit Tour Guide Profile')
                  : t('guides.modalRegisterTitle', 'Register New Tour Guide')}
              </h2>
              <p className="text-xs text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mt-0.5">
                {t('guides.modalSubtitle', 'Ministry of Tourism licensing credential & contact information')}
              </p>
            </div>
          </div>
        </div>

        {/* Scrollable Form Body */}
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
          <div className="p-6 overflow-y-auto space-y-4 flex-1">
            {/* Guide Avatar / Profile Photo */}
            <div>
              <label className="block text-xs font-semibold text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mb-1.5">
                {t('guides.profilePhoto', 'Profile Photo')}
              </label>
              <div className="flex items-center gap-3">
                <div className="w-14 h-14 rounded-md overflow-hidden border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] bg-[#003E83]/10 dark:bg-blue-500/10 flex items-center justify-center shrink-0">
                  {formData.avatar ? (
                    <img
                      src={formData.avatar}
                      alt={formData.name || 'Guide'}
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
                      disabled={isUploadingAvatar}
                      className="px-3 py-1.5 border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] rounded-md hover:bg-[var(--color-surface-hover-light)] dark:hover:bg-[var(--color-surface-hover-dark)] text-xs font-medium text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <Upload className={`w-3.5 h-3.5 ${isUploadingAvatar ? 'animate-spin' : ''}`} />
                      <span>{isUploadingAvatar ? t('common.uploading', 'Uploading...') : t('guides.changePhoto', 'Change Photo')}</span>
                    </button>
                    {formData.avatar && (
                      <button
                        type="button"
                        onClick={() => handleChange('avatar', '')}
                        className="px-2.5 py-1.5 rounded-md text-xs font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 inline-flex items-center gap-1 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{t('guides.removePhoto', 'Remove')}</span>
                      </button>
                    )}
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      onChange={handleAvatarChange}
                      className="hidden"
                    />
                  </div>
                  <input
                    type="text"
                    value={formData.avatar}
                    onChange={(e) => handleChange('avatar', e.target.value)}
                    placeholder={t('guides.photoUrlPlaceholder', 'Paste image URL (https://...) or upload photo')}
                    className="w-full px-3 py-1.5 border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-input)] focus:border-transparent bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] text-xs"
                  />
                  {fileValidationError && (
                    <p className="text-[11px] text-rose-500">{fileValidationError}</p>
                  )}
                </div>
              </div>
            </div>

            {/* Guide Name */}
            <div>
              <label className="block text-xs font-semibold text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mb-1.5">
                {t('guides.guideFullName', 'Guide Full Name')} <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={formData.name}
                onChange={(e) => handleChange('name', e.target.value)}
                placeholder={t('guides.namePlaceholder', 'e.g. Sopheaktra Bun')}
                className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-input)] focus:border-transparent bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] text-sm ${
                  errors.name ? 'border-rose-400 ring-rose-200' : 'border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)]'
                }`}
              />
              {errors.name && <p className="text-[11px] text-rose-500 mt-1">{errors.name}</p>}
            </div>

            {/* License No & Province */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mb-1.5">
                  {t('guides.licenseNo', 'MoT License No.')} <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={formData.license_no}
                  onChange={(e) => handleChange('license_no', e.target.value)}
                  placeholder={t('guides.licensePlaceholder', 'MOT-SR-2026-001')}
                  className={`w-full px-3 py-2 font-mono border rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-input)] focus:border-transparent bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] text-sm ${
                    errors.license_no ? 'border-rose-400' : 'border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)]'
                  }`}
                />
                {errors.license_no && <p className="text-[11px] text-rose-500 mt-1">{errors.license_no}</p>}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mb-1.5">
                  {t('guides.primaryRegion', 'Primary Region')} <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <select
                    value={formData.province}
                    onChange={(e) => handleChange('province', e.target.value)}
                    className="appearance-none w-full px-3 pr-9 py-2 border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-input)] focus:border-transparent bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] text-sm cursor-pointer"
                  >
                    {formData.province && !CAMBODIA_PROVINCES.includes(formData.province) && (
                      <option value={formData.province}>
                        {PROVINCE_KEYS[formData.province] ? t(`guides.${PROVINCE_KEYS[formData.province]}`, formData.province) : formData.province}
                      </option>
                    )}
                    {CAMBODIA_PROVINCES.map((p) => (
                      <option key={p} value={p}>
                        {PROVINCE_KEYS[p] ? t(`guides.${PROVINCE_KEYS[p]}`, p) : p}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                </div>
              </div>
            </div>

            {/* Email & Phone */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mb-1.5">
                  {t('guides.emailAddress', 'Email Address')} <span className="text-rose-500">*</span>
                </label>
                <input
                  type="email"
                  value={formData.email}
                  onChange={(e) => handleChange('email', e.target.value)}
                  placeholder={t('guides.emailPlaceholder', 'guide@cambodiatourism.gov.kh')}
                  className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-input)] focus:border-transparent bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] text-sm ${
                    errors.email ? 'border-rose-400' : 'border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)]'
                  }`}
                />
                {errors.email && <p className="text-[11px] text-rose-500 mt-1">{errors.email}</p>}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mb-1.5">
                  {t('guides.phoneNumber', 'Phone Number')}
                </label>
                <input
                  type="text"
                  value={formData.phone}
                  onChange={(e) => handleChange('phone', e.target.value)}
                  placeholder={t('guides.phonePlaceholder', '+855 12 345 678')}
                  className="w-full px-3 py-2 border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-input)] focus:border-transparent bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] text-sm"
                />
              </div>
            </div>

            {/* Spoken Languages */}
            <div>
              <label className="block text-xs font-semibold text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mb-1.5">
                {t('guides.spokenLanguages', 'Spoken Languages (comma separated)')} <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={formData.languages}
                onChange={(e) => handleChange('languages', e.target.value)}
                placeholder={t('guides.languagesPlaceholder', 'Khmer, English, French, Japanese')}
                className="w-full px-3 py-2 border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-input)] focus:border-transparent bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] text-sm"
              />
              <span className="text-[11px] text-[var(--color-text-muted-light)] mt-1 block">
                {t('guides.languagesHint', 'Separated by commas, e.g. Khmer, English, French')}
              </span>
            </div>

            {/* Daily Rate, Experience & Status */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mb-1.5">
                  {t('guides.dailyRate', 'Daily Rate (USD)')} <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  min="1"
                  value={formData.daily_rate}
                  onChange={(e) => handleChange('daily_rate', e.target.value)}
                  placeholder={t('guides.ratePlaceholder', '45')}
                  className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-input)] focus:border-transparent bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] text-sm ${
                    errors.daily_rate ? 'border-rose-400' : 'border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)]'
                  }`}
                />
                {errors.daily_rate && <p className="text-[11px] text-rose-500 mt-1">{errors.daily_rate}</p>}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mb-1.5">
                  {t('guides.experienceYears', 'Experience (Years)')}
                </label>
                <input
                  type="number"
                  min="0"
                  value={formData.experience_years}
                  onChange={(e) => handleChange('experience_years', e.target.value)}
                  placeholder={t('guides.experiencePlaceholder', '5')}
                  className="w-full px-3 py-2 border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-input)] focus:border-transparent bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mb-1.5">
                  {t('guides.statusLabel', 'Status')}
                </label>
                <div className="relative">
                  <select
                    value={formData.status}
                    onChange={(e) => handleChange('status', e.target.value)}
                    className="appearance-none w-full px-3 pr-9 py-2 border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-input)] focus:border-transparent bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] text-sm cursor-pointer"
                  >
                    <option value="Active">{t('guides.statusAccredited', 'Accredited')}</option>
                    <option value="Inactive">{t('guides.statusInactive', 'Inactive')}</option>
                  </select>
                  <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                </div>
              </div>
            </div>

            {/* Specialties & Historical Focus */}
            <div>
              <label className="block text-xs font-semibold text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mb-1.5">
                {t('guides.specialties', 'Specialties & Focus')}
              </label>
              <textarea
                rows={3}
                value={formData.specialties}
                onChange={(e) => handleChange('specialties', e.target.value)}
                placeholder={t('guides.specialtiesPlaceholder', 'e.g. Angkor Wat bas-reliefs, Angkor Thom history, Kulen waterfalls...')}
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
              {t('guides.cancelBtn', 'Cancel')}
            </button>
            <button
              type="submit"
              disabled={isSubmitting || isUploadingAvatar}
              className="flex-1 py-2.5 px-4 rounded-md bg-[#003E83] hover:bg-[#002e62] active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium text-sm transition-all text-center cursor-pointer shadow-xs flex items-center justify-center gap-1.5"
            >
              {isSubmitting ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>{t('guides.savingBtn', 'Saving...')}</span>
                </>
              ) : editingGuide ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>{t('guides.saveChangesBtn', 'Save Changes')}</span>
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" />
                  <span>{t('guides.registerBtn', 'Register Guide')}</span>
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
