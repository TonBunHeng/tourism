import { Info, HelpCircle, PhoneCall } from 'lucide-react';
import { getStatusColor } from '../../utils/StatusUtils';

export const ITEMS_PER_PAGE = 10;

export const EMPTY_SUPPORT_FORM = {
  type: 'about',
  title: '',
  subtitle: '',
  category: 'About Support',
  content: '',
  tag: '',
  dial_number: '',
  full_number: '',
  hours: '',
  location: '',
  image_url: '',
  sort_order: 0,
  is_active: true,
};

export const INITIAL_SUPPORT_SUMMARY = {
  about_count: 0,
  faqs_count: 0,
  hotlines_count: 0,
  active_count: 0,
  open_inquiries_count: 0,
  total_inquiries_count: 0,
};

export const TYPE_META = {
  about: {
    label: 'About',
    labelKey: 'support.typeAbout',
    icon: Info,
    badge:
      'bg-[var(--color-purple-badge-bg)] dark:bg-[var(--color-purple-badge-dark-bg)] text-[var(--color-purple-badge-text)] dark:text-[var(--color-purple-badge-dark-text)]',
  },
  faq: {
    label: 'FAQ',
    labelKey: 'support.typeFaq',
    icon: HelpCircle,
    badge:
      'bg-[var(--color-info-bg)] dark:bg-[var(--color-info-dark-bg)] text-[var(--color-info-text)] dark:text-[var(--color-info-dark-text)]',
  },
  hotline: {
    label: 'Hotline',
    labelKey: 'support.typeHotline',
    icon: PhoneCall,
    badge:
      'bg-[var(--color-success-bg)] dark:bg-[var(--color-success-dark-bg)] text-[var(--color-success-text)] dark:text-[var(--color-success-dark-text)]',
  },
};

export const SECTION_TITLES = {
  about: 'About Support Cards',
  faq: 'Knowledge Base FAQs',
  hotline: '24/7 Emergency Hotlines',
  all: 'All Help Center Resources',
  inquiries: 'Traveler Support Inquiries',
};

export const SECTION_TITLE_KEYS = {
  about: 'support.sectionAbout',
  faq: 'support.sectionFaq',
  hotline: 'support.sectionHotline',
  all: 'support.sectionAll',
  inquiries: 'support.sectionInquiries',
};

export const INQUIRY_STATUS_KEYS = {
  open: 'support.inquiryStatusOpen',
  in_progress: 'support.inquiryStatusInProgress',
  resolved: 'support.inquiryStatusResolved',
  closed: 'support.inquiryStatusClosed',
};

export function getDefaultCategoryForType(type) {
  if (type === 'hotline') return 'Emergency';
  if (type === 'faq') return 'Passes & Tickets';
  return 'About Support';
}

export function createDefaultFormForTab(activeTab) {
  const defaultType =
    activeTab === 'faq' || activeTab === 'hotline' || activeTab === 'about'
      ? activeTab
      : 'about';

  return {
    ...EMPTY_SUPPORT_FORM,
    type: defaultType,
    category: getDefaultCategoryForType(defaultType),
  };
}

export function mapItemToForm(item) {
  return {
    type: item.type || 'about',
    title: item.title || '',
    subtitle: item.subtitle || '',
    category: item.category || 'About Support',
    content: item.content || '',
    tag: item.tag || '',
    dial_number: item.dial_number || '',
    full_number: item.full_number || '',
    hours: item.hours || '',
    location: item.location || '',
    image_url: item.image_url || '',
    sort_order: item.sort_order ?? 0,
    is_active: item.is_active !== false,
  };
}

export function buildSupportItemPayload(formData) {
  return {
    ...formData,
    title: formData.title.trim(),
    category: formData.category?.trim() || 'General',
    content: formData.content.trim(),
    subtitle: formData.subtitle?.trim() || null,
    tag: formData.tag?.trim() || null,
    dial_number: formData.dial_number?.trim() || null,
    full_number: formData.full_number?.trim() || null,
    hours: formData.hours?.trim() || null,
    location: formData.location?.trim() || null,
    image_url: formData.image_url?.trim() || null,
  };
}

export function getInquiryBadgeClass(status) {
  if (status === 'resolved' || status === 'closed') {
    return getStatusColor('Active');
  }
  if (status === 'in_progress') {
    return 'bg-[var(--color-info-bg)] text-[var(--color-info-text)] border-[var(--color-info-bg)] dark:bg-[var(--color-info-dark-bg)] dark:text-[var(--color-info-dark-text)]';
  }
  return 'bg-[var(--color-warning-bg)] text-[var(--color-warning-text)] border-[var(--color-warning-bg)] dark:bg-[var(--color-warning-dark-bg)] dark:text-[var(--color-warning-dark-text)]';
}
