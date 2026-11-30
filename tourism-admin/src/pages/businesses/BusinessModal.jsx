import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Building2, Check, Plus, Upload, Image as ImageIcon,
  MapPin, Phone, Mail, Globe, Navigation, DollarSign,
  User, FileText, AlertCircle, X as XIcon, ChevronDown,
  Layers, ShieldCheck, Trash2, RefreshCw
} from 'lucide-react';
import { uploadService } from '../../services/uploadService';
import { categoryService } from '../../services/categoryService';
import { provinceService } from '../../services/provinceService';
import { validateImageFile } from '../../utils/fileValidation';
import { useLanguage } from '../../i18n';

const FALLBACK_PROVINCES = [
  'Siem Reap',
  'Phnom Penh',
  'Banteay Meanchey',
  'Battambang',
  'Kampong Cham',
  'Kampong Chhnang',
  'Kampong Speu',
  'Kampong Thom',
  'Kampot',
  'Kandal',
  'Kep',
  'Koh Kong',
  'Kratie',
  'Mondulkiri',
  'Oddar Meanchey',
  'Pailin',
  'Preah Sihanouk',
  'Preah Vihear',
  'Prey Veng',
  'Pursat',
  'Ratanakiri',
  'Stung Treng',
  'Svay Rieng',
  'Takeo',
  'Tboung Khmum'
];

const FALLBACK_CATEGORIES = [
  'Hospitality & Hotels',
  'Tour & Travel Agency',
  'Dining',
  'Resort & Hotel',
  'Adventure & Tour',
  'Transport & Logistics',
  'Souvenir & Handicrafts',
  'Temple',
  'Historical Site',
  'Nature',
  'Museum',
  'Palace'
];

const EMPTY_FORM = {
  name: '',
  category_id: '',
  category_name: '',
  province_id: '',
  province: '',
  price_tier: '',
  image: '',
  description: '',
  address: '',
  phone: '',
  email: '',
  website: '',
  latitude: '',
  longitude: '',
  owner_name: '',
  owner_email: '',
  owner_phone: '',
  license_number: '',
  verification_status: 'pending'
};

const INPUT_BASE_CLASS =
  'w-full bg-[var(--color-bg-light)] dark:bg-[var(--color-input-dark-bg)] border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)]/70 rounded-md text-sm text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] placeholder-[var(--color-text-muted-light)] focus:outline-none focus:ring-2 focus:ring-[var(--color-input)] transition-all';

const LABEL_CLASS =
  'block text-xs font-semibold uppercase tracking-wider text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mb-1.5';

export default function BusinessModal({
  isOpen,
  onClose,
  editingBusiness = null,
  onSubmit
}) {
  const { t } = useLanguage();
  const fileInputRef = useRef(null);
  const bodyRef = useRef(null);

  const priceTiers = [
    { value: '$', label: t('businesses.tierBudget', '$ Budget') },
    { value: '$$', label: t('businesses.tierModerate', '$$ Moderate') },
    { value: '$$$', label: t('businesses.tierLuxury', '$$$ Luxury') },
    { value: '$$$$', label: t('businesses.tierPremium', '$$$$ Premium') }
  ];

  const [formData, setFormData] = useState(EMPTY_FORM);
  const [categories, setCategories] = useState(
    FALLBACK_CATEGORIES.map((name) => ({ id: null, name }))
  );
  const [provinces, setProvinces] = useState(
    FALLBACK_PROVINCES.map((name) => ({ id: null, name }))
  );
  const [errors, setErrors] = useState({});
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [fileValidationError, setFileValidationError] = useState('');
  const [imageLoadError, setImageLoadError] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  // Load categories & provinces from API if available
  useEffect(() => {
    categoryService.getCategories({ all: true })
      .then((res) => {
        const list = Array.isArray(res?.data) ? res.data : (Array.isArray(res) ? res : []);
        if (list.length > 0) {
          const merged = list.map((c) => ({ id: c.id ?? null, name: c.name }));
          FALLBACK_CATEGORIES.forEach((name) => {
            if (!merged.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
              merged.push({ id: null, name });
            }
          });
          setCategories(merged);
        }
      })
      .catch(() => {});

    provinceService.getProvinces({ all: true })
      .then((res) => {
        const list = Array.isArray(res?.data) ? res.data : (Array.isArray(res) ? res : []);
        if (list.length > 0) {
          const merged = list.map((p) => ({ id: p.id ?? null, name: p.name }));
          FALLBACK_PROVINCES.forEach((name) => {
            if (!merged.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
              merged.push({ id: null, name });
            }
          });
          setProvinces(merged);
        }
      })
      .catch(() => {});
  }, []);

  // Handle ESC key and prevent body scrolling
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
      const handleKeyDown = (e) => {
        if (e.key === 'Escape' && !isSubmitting) onClose?.();
      };
      window.addEventListener('keydown', handleKeyDown);
      return () => {
        document.body.style.overflow = 'unset';
        window.removeEventListener('keydown', handleKeyDown);
      };
    }
  }, [isOpen, onClose, isSubmitting]);

  // Sync editing data
  useEffect(() => {
    if (editingBusiness) {
      const existingImg =
        editingBusiness.cover_image_url ||
        editingBusiness.image ||
        editingBusiness.image_url ||
        editingBusiness.cover_image ||
        editingBusiness.photo ||
        editingBusiness.thumbnail ||
        editingBusiness.logo ||
        (Array.isArray(editingBusiness.images)
          ? (editingBusiness.images[0]?.image_url || editingBusiness.images[0])
          : '') ||
        '';

      const catName =
        editingBusiness.category?.name ||
        editingBusiness.category_name ||
        (typeof editingBusiness.category === 'string' ? editingBusiness.category : '') ||
        '';
      const catId = editingBusiness.category?.id || editingBusiness.category_id || '';

      const provName =
        editingBusiness.province?.name ||
        (typeof editingBusiness.province === 'string' ? editingBusiness.province : '') ||
        '';
      const provId = editingBusiness.province?.id || editingBusiness.province_id || '';

      const latVal = editingBusiness.latitude ?? editingBusiness.lat;
      const lngVal = editingBusiness.longitude ?? editingBusiness.lng;

      setFormData({
        name: editingBusiness.name || '',
        category_id: catId ? String(catId) : '',
        category_name: catName,
        province_id: provId ? String(provId) : '',
        province: provName,
        price_tier: editingBusiness.price_range || editingBusiness.price_tier || editingBusiness.price || '',
        image: existingImg,
        description: editingBusiness.description || '',
        address: editingBusiness.address || '',
        phone: editingBusiness.phone || editingBusiness.owner?.phone || editingBusiness.owner_phone || '',
        email: editingBusiness.email || editingBusiness.owner?.email || editingBusiness.owner_email || '',
        website: editingBusiness.website || '',
        latitude: latVal !== null && latVal !== undefined ? String(latVal) : '',
        longitude: lngVal !== null && lngVal !== undefined ? String(lngVal) : '',
        owner_name: editingBusiness.owner?.name || editingBusiness.owner_name || '',
        owner_email: editingBusiness.owner?.email || editingBusiness.owner_email || '',
        owner_phone: editingBusiness.owner?.phone || editingBusiness.owner_phone || '',
        license_number: editingBusiness.license_number || editingBusiness.tax_id || '',
        verification_status:
          editingBusiness.status === 'suspended'
            ? 'suspended'
            : (editingBusiness.verification_status || editingBusiness.status || 'pending')
      });
    } else {
      setFormData(EMPTY_FORM);
    }
    setErrors({});
    setFileValidationError('');
    setImageLoadError(false);
    setIsSubmitting(false);
  }, [editingBusiness, isOpen]);

  const handleChange = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (field === 'image') {
      setImageLoadError(false);
    }
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: '' }));
    }
  };

  const processImageFile = async (file) => {
    if (!file) return;

    setFileValidationError('');
    const validation = validateImageFile(file);
    if (!validation.valid) {
      setFileValidationError(validation.error);
      return;
    }

    setIsUploadingImage(true);
    try {
      const reader = new FileReader();
      reader.onload = (event) => {
        handleChange('image', event.target.result);
      };
      reader.readAsDataURL(file);

      const res = await uploadService.uploadFile(file, 'businesses');
      if (res?.success && res.data?.url) {
        handleChange('image', res.data.url);
      }
    } catch (err) {
      console.warn('Business image upload fallback to local preview:', err);
    } finally {
      setIsUploadingImage(false);
    }
  };

  const handleImageFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (file) {
      await processImageFile(file);
    }
    if (e.target) e.target.value = '';
  };

  const handleDrop = async (e) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      await processImageFile(file);
    }
  };

  const validate = () => {
    const newErrors = {};
    if (!formData.name.trim()) {
      newErrors.name = t('businesses.nameRequired', 'Business name is required');
    }
    if (!formData.category_name) {
      newErrors.category_name = t('businesses.categoryRequired', 'Business category is required');
    }
    if (!formData.province) {
      newErrors.province = t('businesses.provinceRequired', 'Province is required');
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (formData.email.trim() && !emailRegex.test(formData.email.trim())) {
      newErrors.email = t('businesses.emailInvalid', 'Please enter a valid business email address');
    }

    if (!editingBusiness) {
      if (!formData.owner_name.trim()) {
        newErrors.owner_name = t('businesses.ownerNameRequired', 'Owner name is required');
      }
      if (!formData.owner_email.trim()) {
        newErrors.owner_email = t('businesses.ownerEmailRequired', 'Owner email is required');
      } else if (!emailRegex.test(formData.owner_email.trim())) {
        newErrors.owner_email = t('businesses.ownerEmailInvalid', 'Please enter a valid owner email address');
      }
    } else if (formData.owner_email.trim() && !emailRegex.test(formData.owner_email.trim())) {
      newErrors.owner_email = t('businesses.ownerEmailInvalid', 'Please enter a valid owner email address');
    }

    return newErrors;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const validationErrors = validate();
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      bodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setIsSubmitting(true);
    try {
      await onSubmit(formData);
    } catch {
      // Error notification is displayed by parent handler
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  const errorList = Object.values(errors).filter(Boolean);

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-alert-backdrop"
      onClick={() => !isSubmitting && onClose?.()}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] border border-[var(--color-border-subtle-light)] dark:border-[var(--color-modal-border)] rounded-md max-w-3xl w-full shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-alert-popup"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-[var(--color-border-subtle-light)] dark:border-[var(--color-modal-border)] bg-[var(--color-surface-hover-light)]/50 dark:bg-[var(--color-surface-hover-dark)]/30 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-md bg-[#003E83]/10 dark:bg-blue-500/10 flex items-center justify-center text-[#003E83] dark:text-blue-400 shrink-0">
              <Building2 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] truncate">
                {editingBusiness
                  ? t('businesses.editTitle', 'Edit Business Profile')
                  : t('businesses.addTitle', 'Add New Business Profile')}
              </h3>
              <p className="text-xs text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mt-0.5 truncate">
                {editingBusiness
                  ? t('businesses.editSubtitle', 'Updating record #{id}').replace('{id}', editingBusiness.id)
                  : t('businesses.addSubtitle', 'Register a commercial business entity in AngkorVerses')}
              </p>
            </div>
          </div>
        </div>

        {/* Modal Form Body */}
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
          <div ref={bodyRef} className="p-6 space-y-6 overflow-y-auto flex-1">
            {fileValidationError && (
              <div className="p-3 rounded-md bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 flex items-center gap-2 text-xs text-red-700 dark:text-red-400 font-medium">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{fileValidationError}</span>
              </div>
            )}

            {errorList.length > 0 && (
              <div className="p-3 rounded-md bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 flex items-start gap-2 text-xs text-red-700 dark:text-red-400">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <p className="font-semibold">{t('businesses.validationErrorTitle', 'Please check the required fields:')}</p>
                  <p>{errorList.join(' • ')}</p>
                </div>
              </div>
            )}

            {/* SECTION 1: BASIC BUSINESS INFO */}
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] border-b border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)]/50 pb-2">
                <Building2 size={14} className="text-[#003E83] dark:text-blue-400" />
                <span>{t('businesses.basicInfo', 'Basic Business Info')}</span>
              </div>

              <div className="space-y-4">
                {/* Business Name */}
                <div>
                  <label className={LABEL_CLASS}>
                    {t('businesses.businessName', 'Business Name')} <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                    <input
                      type="text"
                      value={formData.name}
                      onChange={(e) => handleChange('name', e.target.value)}
                      placeholder={t('businesses.businessNamePlaceholder', 'e.g. Angkor Boutique Hotel & Spa')}
                      className={`${INPUT_BASE_CLASS} pl-9 pr-4 py-2.5 ${errors.name ? 'border-rose-400 focus:ring-rose-300' : ''}`}
                    />
                  </div>
                  {errors.name && <p className="text-xs text-rose-500 mt-1">{errors.name}</p>}
                </div>

                {/* Category, Province & Price Tier */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className={LABEL_CLASS}>
                      {t('businesses.category', 'Category')} <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <Layers className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                      <select
                        value={formData.category_name}
                        onChange={(e) => {
                          const cat = categories.find((c) => c.name === e.target.value);
                          handleChange('category_name', e.target.value);
                          handleChange('category_id', cat?.id ? String(cat.id) : '');
                        }}
                        className={`appearance-none ${INPUT_BASE_CLASS} pl-9 pr-9 py-2.5 cursor-pointer ${errors.category_name ? 'border-rose-400' : ''}`}
                      >
                        <option value="">{t('businesses.selectCategory', 'Select a category')}</option>
                        {categories.map((c) => (
                          <option key={c.id || c.name} value={c.name}>{c.name}</option>
                        ))}
                      </select>
                      <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                    </div>
                    {errors.category_name && <p className="text-xs text-rose-500 mt-1">{errors.category_name}</p>}
                  </div>

                  <div>
                    <label className={LABEL_CLASS}>
                      {t('businesses.province', 'Province')} <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                      <select
                        value={formData.province}
                        onChange={(e) => {
                          const prov = provinces.find((p) => p.name === e.target.value);
                          handleChange('province', e.target.value);
                          handleChange('province_id', prov?.id ? String(prov.id) : '');
                        }}
                        className={`appearance-none ${INPUT_BASE_CLASS} pl-9 pr-9 py-2.5 cursor-pointer ${errors.province ? 'border-rose-400' : ''}`}
                      >
                        <option value="">{t('businesses.selectProvince', 'Select a province')}</option>
                        {provinces.map((p) => (
                          <option key={p.id || p.name} value={p.name}>{p.name}</option>
                        ))}
                      </select>
                      <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                    </div>
                    {errors.province && <p className="text-xs text-rose-500 mt-1">{errors.province}</p>}
                  </div>

                  <div>
                    <label className={LABEL_CLASS}>
                      {t('businesses.priceTier', 'Price Tier')}
                    </label>
                    <div className="relative">
                      <DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                      <select
                        value={formData.price_tier}
                        onChange={(e) => handleChange('price_tier', e.target.value)}
                        className={`appearance-none ${INPUT_BASE_CLASS} pl-9 pr-9 py-2.5 cursor-pointer`}
                      >
                        <option value="">{t('businesses.selectPriceTier', 'Optional')}</option>
                        {priceTiers.map((tier) => (
                          <option key={tier.value} value={tier.value}>{tier.label}</option>
                        ))}
                      </select>
                      <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                    </div>
                  </div>
                </div>

                {/* Cover Image URL & Upload */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)]">
                      {t('businesses.coverImage', 'Cover Image URL / Photo Upload')}
                    </label>
                    <span className="text-[11px] text-[var(--color-text-muted-light)] dark:text-[var(--color-text-secondary-dark)]">
                      {t('businesses.uploadHint', 'Paste URL, copy link, or drop picture')}
                    </span>
                  </div>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    onChange={handleImageFileChange}
                    className="hidden"
                  />

                  {formData.image ? (
                    <div
                      onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
                      onDragLeave={() => setIsDragging(false)}
                      onDrop={handleDrop}
                      className={`relative w-full h-44 rounded-md overflow-hidden border shadow-xs group mb-2.5 bg-[var(--color-surface-hover-light)] dark:bg-[var(--color-surface-hover-dark)] transition-all ${
                        isDragging
                          ? 'border-[#003E83] ring-2 ring-[#003E83]/30'
                          : 'border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)]'
                      }`}
                    >
                      {!imageLoadError ? (
                        <img
                          src={formData.image}
                          alt="Cover Preview"
                          className="w-full h-full object-cover"
                          onError={() => setImageLoadError(true)}
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center text-center p-4">
                          <ImageIcon className="w-8 h-8 text-gray-400 mb-1.5" />
                          <p className="text-xs font-medium text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)]">
                            {t('businesses.imagePreviewUnavailable', 'Preview unavailable for this URL. You can still upload a new photo.')}
                          </p>
                        </div>
                      )}

                      <div className="absolute top-2.5 left-2.5 inline-flex items-center gap-1.5 bg-black/65 backdrop-blur-xs text-white text-[11px] font-medium px-2.5 py-1 rounded-md pointer-events-none">
                        <span className={`w-1.5 h-1.5 rounded-full ${imageLoadError ? 'bg-amber-400' : 'bg-emerald-400'}`} />
                        <span>{t('businesses.photoAttached', 'Photo Attached')}</span>
                      </div>

                      <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          disabled={isUploadingImage}
                          className="px-2.5 py-1.5 rounded-md bg-white/95 hover:bg-white text-gray-900 text-xs font-semibold shadow-sm inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
                        >
                          <Upload className={`w-3.5 h-3.5 ${isUploadingImage ? 'animate-spin' : ''}`} />
                          <span>{isUploadingImage ? t('businesses.uploading', 'Uploading...') : t('businesses.changePhoto', 'Change Photo')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleChange('image', '')}
                          className="p-1.5 rounded-md bg-red-600/95 hover:bg-red-700 text-white shadow-sm transition-colors cursor-pointer"
                          title={t('businesses.removePicture', 'Remove picture')}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div
                      onClick={() => fileInputRef.current?.click()}
                      onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
                      onDragLeave={() => setIsDragging(false)}
                      onDrop={handleDrop}
                      className={`flex flex-col items-center justify-center p-5 border-2 border-dashed rounded-md cursor-pointer transition-all mb-2.5 ${
                        isDragging
                          ? 'border-[#003E83] bg-blue-50/50 dark:bg-blue-950/20'
                          : 'border-gray-300 dark:border-zinc-700 bg-gray-50/70 dark:bg-zinc-800/40 hover:border-[#003E83] dark:hover:border-[#003E83]'
                      }`}
                    >
                      <Upload className={`w-6 h-6 text-gray-400 mb-1.5 ${isUploadingImage ? 'animate-bounce' : ''}`} />
                      <p className="text-xs font-medium text-[var(--color-text-primary-light)] dark:text-[var(--color-white)]">
                        {isUploadingImage
                          ? t('businesses.uploading', 'Uploading...')
                          : t('businesses.dragDropText', 'Drag & drop picture here, or click to browse')}
                      </p>
                      <p className="text-[11px] text-[var(--color-text-muted-light)] dark:text-[var(--color-text-secondary-dark)] mt-0.5">
                        {t('businesses.supportsFormats', 'Supports PNG, JPG, JPEG, WEBP up to 5MB')}
                      </p>
                    </div>
                  )}

                  <div className="relative">
                    <ImageIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                    <input
                      type="text"
                      value={formData.image}
                      onChange={(e) => handleChange('image', e.target.value)}
                      placeholder={t('businesses.imagePlaceholder', 'Or paste image URL (https://...)')}
                      className={`${INPUT_BASE_CLASS} pl-9 pr-9 py-2 text-xs sm:text-sm`}
                    />
                    {formData.image && (
                      <button
                        type="button"
                        onClick={() => handleChange('image', '')}
                        title={t('businesses.removePicture', 'Clear image URL')}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded text-gray-400 hover:text-gray-600 dark:hover:text-zinc-200 cursor-pointer"
                      >
                        <XIcon className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Description & Story */}
                <div>
                  <label className={LABEL_CLASS}>
                    {t('businesses.description', 'Description & Story')}
                  </label>
                  <div className="relative">
                    <FileText className="absolute left-3 top-3 w-4 h-4 text-gray-400 pointer-events-none" />
                    <textarea
                      rows={3}
                      value={formData.description}
                      onChange={(e) => handleChange('description', e.target.value)}
                      placeholder={t('businesses.descPlaceholder', 'Describe your hospitality services, atmosphere, and amenities...')}
                      className={`${INPUT_BASE_CLASS} pl-9 pr-4 py-2.5 resize-none`}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* SECTION 2: CONTACT & LOCATION */}
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] border-b border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)]/50 pb-2">
                <MapPin size={14} className="text-[#003E83] dark:text-blue-400" />
                <span>{t('businesses.contactLocation', 'Contact & Location')}</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Full Address */}
                <div className="sm:col-span-2">
                  <label className={LABEL_CLASS}>
                    {t('businesses.fullAddress', 'Full Address')}
                  </label>
                  <div className="relative">
                    <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                    <input
                      type="text"
                      value={formData.address}
                      onChange={(e) => handleChange('address', e.target.value)}
                      placeholder={t('businesses.addressPlaceholder', 'Street address, Village, Sangkat...')}
                      className={`${INPUT_BASE_CLASS} pl-9 pr-4 py-2.5`}
                    />
                  </div>
                </div>

                {/* Phone */}
                <div>
                  <label className={LABEL_CLASS}>
                    {t('businesses.phone', 'Phone')}
                  </label>
                  <div className="relative">
                    <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                    <input
                      type="text"
                      value={formData.phone}
                      onChange={(e) => handleChange('phone', e.target.value)}
                      placeholder="+855 12 345 678"
                      className={`${INPUT_BASE_CLASS} pl-9 pr-4 py-2.5`}
                    />
                  </div>
                </div>

                {/* Email */}
                <div>
                  <label className={LABEL_CLASS}>
                    {t('businesses.email', 'Email')}
                  </label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                    <input
                      type="email"
                      value={formData.email}
                      onChange={(e) => handleChange('email', e.target.value)}
                      placeholder="contact@business.com"
                      className={`${INPUT_BASE_CLASS} pl-9 pr-4 py-2.5 ${errors.email ? 'border-rose-400' : ''}`}
                    />
                  </div>
                  {errors.email && <p className="text-xs text-rose-500 mt-1">{errors.email}</p>}
                </div>

                {/* Location / Website */}
                <div className="sm:col-span-2">
                  <label className={LABEL_CLASS}>
                    {t('businesses.website', 'Website / Location Link')}
                  </label>
                  <div className="relative">
                    <Globe className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                    <input
                      type="text"
                      value={formData.website}
                      onChange={(e) => handleChange('website', e.target.value)}
                      placeholder="https://... or Google Maps link"
                      className={`${INPUT_BASE_CLASS} pl-9 pr-4 py-2.5`}
                    />
                  </div>
                </div>

                {/* Coordinates */}
                <div>
                  <label className={LABEL_CLASS}>
                    {t('businesses.latitude', 'Latitude (Optional)')}
                  </label>
                  <div className="relative">
                    <Navigation className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                    <input
                      type="text"
                      value={formData.latitude}
                      onChange={(e) => handleChange('latitude', e.target.value)}
                      placeholder="13.3633"
                      className={`${INPUT_BASE_CLASS} pl-9 pr-4 py-2.5`}
                    />
                  </div>
                </div>

                <div>
                  <label className={LABEL_CLASS}>
                    {t('businesses.longitude', 'Longitude (Optional)')}
                  </label>
                  <div className="relative">
                    <Navigation className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                    <input
                      type="text"
                      value={formData.longitude}
                      onChange={(e) => handleChange('longitude', e.target.value)}
                      placeholder="103.8564"
                      className={`${INPUT_BASE_CLASS} pl-9 pr-4 py-2.5`}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* SECTION 3: OWNER & ADMINISTRATIVE DETAILS */}
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] border-b border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)]/50 pb-2">
                <User size={14} className="text-[#003E83] dark:text-blue-400" />
                <span>{t('businesses.ownerAdmin', 'Owner & Administrative Details')}</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Owner Name */}
                <div>
                  <label className={LABEL_CLASS}>
                    {t('businesses.ownerName', 'Owner Full Name')} {!editingBusiness && <span className="text-rose-500">*</span>}
                  </label>
                  <div className="relative">
                    <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                    <input
                      type="text"
                      value={formData.owner_name}
                      onChange={(e) => handleChange('owner_name', e.target.value)}
                      placeholder={t('businesses.ownerNamePlaceholder', 'e.g. Sok Sovann')}
                      className={`${INPUT_BASE_CLASS} pl-9 pr-4 py-2.5 ${errors.owner_name ? 'border-rose-400' : ''}`}
                    />
                  </div>
                  {errors.owner_name && <p className="text-xs text-rose-500 mt-1">{errors.owner_name}</p>}
                </div>

                {/* Owner Email */}
                <div>
                  <label className={LABEL_CLASS}>
                    {t('businesses.ownerEmail', 'Owner Email Address')} {!editingBusiness && <span className="text-rose-500">*</span>}
                  </label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                    <input
                      type="email"
                      value={formData.owner_email}
                      onChange={(e) => handleChange('owner_email', e.target.value)}
                      placeholder="e.g. info@angkor-hotel.com"
                      className={`${INPUT_BASE_CLASS} pl-9 pr-4 py-2.5 ${errors.owner_email ? 'border-rose-400' : ''}`}
                    />
                  </div>
                  {errors.owner_email && <p className="text-xs text-rose-500 mt-1">{errors.owner_email}</p>}
                </div>

                {/* Owner Phone */}
                <div>
                  <label className={LABEL_CLASS}>
                    {t('businesses.ownerPhone', 'Owner Phone Contact')}
                  </label>
                  <div className="relative">
                    <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                    <input
                      type="text"
                      value={formData.owner_phone}
                      onChange={(e) => handleChange('owner_phone', e.target.value)}
                      placeholder="e.g. +855 12 884 920"
                      className={`${INPUT_BASE_CLASS} pl-9 pr-4 py-2.5`}
                    />
                  </div>
                </div>

                {/* Commercial License / Tax ID */}
                <div>
                  <label className={LABEL_CLASS}>
                    {t('businesses.licenseNumber', 'Commercial License / Tax ID')}
                  </label>
                  <div className="relative">
                    <FileText className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                    <input
                      type="text"
                      value={formData.license_number}
                      onChange={(e) => handleChange('license_number', e.target.value)}
                      placeholder="e.g. MOT-2024-REG"
                      className={`${INPUT_BASE_CLASS} pl-9 pr-4 py-2.5`}
                    />
                  </div>
                </div>

                {/* Verification Status */}
                <div className="sm:col-span-2">
                  <label className={LABEL_CLASS}>
                    {t('businesses.verificationStatus', 'Verification Status')}
                  </label>
                  <div className="relative">
                    <ShieldCheck className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                    <select
                      value={formData.verification_status}
                      onChange={(e) => handleChange('verification_status', e.target.value)}
                      className={`appearance-none ${INPUT_BASE_CLASS} pl-9 pr-9 py-2.5 cursor-pointer capitalize`}
                    >
                      <option value="pending">{t('businesses.statusPending', 'Pending Review')}</option>
                      <option value="approved">{t('businesses.statusApproved', 'Approved')}</option>
                      <option value="suspended">{t('businesses.statusSuspended', 'Suspended')}</option>
                      <option value="rejected">{t('businesses.statusRejected', 'Rejected')}</option>
                    </select>
                    <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-3 px-6 py-4 border-t border-[var(--color-border-subtle-light)] dark:border-[var(--color-modal-border)] bg-[var(--color-surface-hover-light)]/40 dark:bg-[var(--color-surface-hover-dark)]/20 shrink-0">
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
              disabled={!formData?.name?.trim() || isUploadingImage || isSubmitting}
              className="flex-1 py-2.5 px-4 rounded-md bg-[#003E83] hover:bg-[#002e62] active:scale-[0.98] text-white font-medium text-sm transition-all disabled:opacity-50 disabled:cursor-not-allowed text-center cursor-pointer shadow-xs flex items-center justify-center gap-1.5"
            >
              {isSubmitting ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>{editingBusiness ? t('businesses.updatingProfileBtn', 'Updating...') : t('businesses.creatingBusinessBtn', 'Creating...')}</span>
                </>
              ) : editingBusiness ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>{t('businesses.updateProfileBtn', 'Update Profile')}</span>
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" />
                  <span>{t('businesses.createBusinessBtn', 'Create Business')}</span>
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
