export const normalizeRole = (role) => {
  if (!role) return 'user';
  const cleaned = String(role).toLowerCase().trim().replace(/[\s/-]+/g, '_');
  if (['super_admin', 'superadmin'].includes(cleaned)) return 'super_admin';
  if (['admin', 'administrator'].includes(cleaned)) return 'admin';
  if (['guide_editor', 'guide', 'editor', 'tourism_content_editor', 'content_editor'].includes(cleaned)) return 'guide_editor';
  if (['business_owner', 'business', 'owner'].includes(cleaned)) return 'business_owner';
  return cleaned;
};

export const PERMISSION_MODULES = [
  // Standard Modules (Assignable by Super Admin and Admin)
  { key: 'dashboard', label: 'Dashboard Overview', i18nKey: 'users.permDashboard', group: 'standard', privileged: false },
  { key: 'places', label: 'Places & Attractions', i18nKey: 'users.permPlaces', group: 'standard', privileged: false },
  { key: 'categories', label: 'Categories', i18nKey: 'users.permCategories', group: 'standard', privileged: false },
  { key: 'provinces', label: 'Provinces', i18nKey: 'users.permProvinces', group: 'standard', privileged: false },
  { key: 'galleries', label: 'Galleries & Media', i18nKey: 'users.permGalleries', group: 'standard', privileged: false },
  { key: 'events', label: 'Events & Festivals', i18nKey: 'users.permEvents', group: 'standard', privileged: false },
  { key: 'bookings', label: 'Bookings Management', i18nKey: 'users.permBookings', group: 'standard', privileged: false },
  { key: 'tours', label: 'Tour Packages', i18nKey: 'users.permTours', group: 'standard', privileged: false },
  { key: 'guides', label: 'Tour Guides', i18nKey: 'users.permGuides', group: 'standard', privileged: false },
  { key: 'ratings', label: 'Ratings & Reviews', i18nKey: 'users.permRatings', group: 'standard', privileged: false },
  { key: 'favorites', label: 'Favorites', i18nKey: 'users.permFavorites', group: 'standard', privileged: false },
  { key: 'notifications', label: 'Notifications', i18nKey: 'users.permNotifications', group: 'standard', privileged: false },
  { key: 'support', label: 'Help Center & Support', i18nKey: 'users.permSupport', group: 'standard', privileged: false },

  // Privileged Modules (Assignable by Super Admin only)
  { key: 'businesses', label: 'Businesses & Verification', i18nKey: 'users.permBusinesses', group: 'privileged', privileged: true },
  { key: 'finance', label: 'Finance & Payments', i18nKey: 'users.permFinance', group: 'privileged', privileged: true },
  { key: 'reports', label: 'Reports & Analytics', i18nKey: 'users.permReports', group: 'privileged', privileged: true },
  { key: 'users', label: 'User Management', i18nKey: 'users.permUsers', group: 'privileged', privileged: true },
  { key: 'tracking', label: 'Users Tracking', i18nKey: 'users.permTracking', group: 'privileged', privileged: true },
  { key: 'security', label: 'Security Alerts', i18nKey: 'users.permSecurity', group: 'privileged', privileged: true },
  { key: 'settings', label: 'System Settings & Backups', i18nKey: 'users.permSettings', group: 'privileged', privileged: true },
  { key: 'deletion_requests', label: 'Deletion Requests', i18nKey: 'users.permDeletionRequests', group: 'privileged', privileged: true },
];

export const STANDARD_PERMISSION_KEYS = PERMISSION_MODULES
  .filter((m) => !m.privileged)
  .map((m) => m.key);

export const PRIVILEGED_PERMISSION_KEYS = PERMISSION_MODULES
  .filter((m) => m.privileged)
  .map((m) => m.key);

export const ALL_PERMISSION_KEYS = PERMISSION_MODULES.map((m) => m.key);

export const getDefaultPermissionsForRole = (role) => {
  const norm = normalizeRole(role);
  if (norm === 'super_admin') return [...ALL_PERMISSION_KEYS];
  if (norm === 'admin') return ALL_PERMISSION_KEYS.filter((k) => k !== 'deletion_requests');
  if (norm === 'guide_editor') return [...STANDARD_PERMISSION_KEYS];
  return [];
};

export const normalizePermissionList = (permissions) => {
  if (!Array.isArray(permissions)) return [];
  const allowedSet = new Set(ALL_PERMISSION_KEYS);
  return Array.from(new Set(permissions.map((p) => String(p).toLowerCase().trim()).filter((p) => allowedSet.has(p))));
};

export const getEffectiveUserPermissions = (user) => {
  if (!user) return [];
  const norm = normalizeRole(user.role);
  if (norm === 'super_admin') return [...ALL_PERMISSION_KEYS];
  if (Array.isArray(user.permissions)) {
    return normalizePermissionList(user.permissions);
  }
  return getDefaultPermissionsForRole(norm);
};

export const hasUserPermission = (user, required) => {
  if (!user) return false;
  if (normalizeRole(user.role) === 'super_admin') return true;
  if (!required) return true;
  const effective = getEffectiveUserPermissions(user);
  if (Array.isArray(required)) {
    return required.some((perm) => effective.includes(perm));
  }
  return effective.includes(required);
};

export const canUserAccessAdminPortal = (user) => {
  if (!user || !user.role) return false;
  if (normalizeRole(user.role) === 'super_admin') return true;
  return getEffectiveUserPermissions(user).length > 0;
};
