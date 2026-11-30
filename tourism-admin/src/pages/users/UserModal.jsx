import { useState, useRef, useEffect } from "react";
import {
  User,
  Mail,
  Phone,
  MapPin,
  Camera,
  Trash2,
  ChevronDown,
  AlertCircle,
  Lock,
  ShieldAlert,
  UserPlus,
  Shield,
  ShieldCheck,
  CheckCircle2,
  Plus,
  Check
} from "lucide-react";
import uploadService from "../../services/uploadService";
import { validateImageFile } from "../../utils/fileValidation";
import authService, { normalizeRole } from "../../services/authService";
import {
  PERMISSION_MODULES,
  ALL_PERMISSION_KEYS,
  STANDARD_PERMISSION_KEYS,
  getDefaultPermissionsForRole,
  getEffectiveUserPermissions,
  normalizePermissionList
} from "../../utils/permissions";
import { useLanguage } from "../../i18n";

export default function UserModal({
  isOpen,
  editingUser,
  userData,
  newUserData,
  onUserChange,
  onNewUserChange,
  onClose,
  onSubmit
}) {
  const { t } = useLanguage();
  const [isUploading, setIsUploading] = useState(false);
  const [fileValidationError, setFileValidationError] = useState('');
  const fileInputRef = useRef(null);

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

  const currentUser = authService.getCurrentUser();
  const isSuperAdmin = normalizeRole(currentUser?.role) === 'super_admin';
  const currentUserPerms = getEffectiveUserPermissions(currentUser);

  const data = editingUser ? userData : newUserData;
  const targetRole = normalizeRole(data.role);
  const isEditingSuperAdmin = editingUser && normalizeRole(editingUser.role) === 'super_admin';
  const isEditingOtherAdmin = editingUser && normalizeRole(editingUser.role) === 'admin' && Number(editingUser.id) !== Number(currentUser?.id);
  const isEditingSelfAdmin = editingUser && normalizeRole(editingUser.role) === 'admin' && Number(editingUser.id) === Number(currentUser?.id);
  const isBlockedFromEditing = (isEditingSuperAdmin || isEditingOtherAdmin) && !isSuperAdmin;

  const updateData = (patch) => {
    const next = { ...data, ...patch };
    if (editingUser && onUserChange) {
      onUserChange(next);
    } else if (onNewUserChange) {
      onNewUserChange(next);
    }
  };

  const handleChange = (field, value) => {
    updateData({ [field]: value });
  };

  const filterAssignableDefaults = (role) => {
    const defaults = getDefaultPermissionsForRole(role);
    if (isSuperAdmin) return defaults;
    return defaults.filter((key) => STANDARD_PERMISSION_KEYS.includes(key) && currentUserPerms.includes(key));
  };

  const handleRoleChange = (nextRole) => {
    const norm = normalizeRole(nextRole);
    updateData({
      role: norm,
      permissions: filterAssignableDefaults(norm),
    });
  };

  const currentPermissions = targetRole === 'super_admin'
    ? ALL_PERMISSION_KEYS
    : (Array.isArray(data.permissions)
      ? normalizePermissionList(data.permissions)
      : getDefaultPermissionsForRole(targetRole));

  const canToggleModule = (mod) => {
    if (isBlockedFromEditing || targetRole === 'super_admin') return false;
    if (isSuperAdmin) return true;
    return !mod.privileged && currentUserPerms.includes(mod.key);
  };

  const handleTogglePermission = (mod) => {
    if (!canToggleModule(mod)) return;
    const exists = currentPermissions.includes(mod.key);
    const nextPerms = exists
      ? currentPermissions.filter((k) => k !== mod.key)
      : [...currentPermissions, mod.key];
    handleChange("permissions", normalizePermissionList(nextPerms));
  };

  const handleSelectAllPermissions = () => {
    if (isBlockedFromEditing || targetRole === 'super_admin') return;
    if (isSuperAdmin) {
      handleChange("permissions", [...ALL_PERMISSION_KEYS]);
    } else {
      const preservedPrivileged = currentPermissions.filter((k) => !STANDARD_PERMISSION_KEYS.includes(k));
      const assignableStandard = STANDARD_PERMISSION_KEYS.filter((k) => currentUserPerms.includes(k));
      handleChange("permissions", normalizePermissionList([...preservedPrivileged, ...assignableStandard]));
    }
  };

  const handleClearPermissions = () => {
    if (isBlockedFromEditing || targetRole === 'super_admin') return;
    if (isSuperAdmin) {
      handleChange("permissions", []);
    } else {
      const preservedPrivileged = currentPermissions.filter((k) => !STANDARD_PERMISSION_KEYS.includes(k));
      handleChange("permissions", preservedPrivileged);
    }
  };

  const handleResetRoleDefaults = () => {
    if (isBlockedFromEditing || targetRole === 'super_admin') return;
    if (isSuperAdmin) {
      handleChange("permissions", getDefaultPermissionsForRole(targetRole));
    } else {
      const preservedPrivileged = currentPermissions.filter((k) => !STANDARD_PERMISSION_KEYS.includes(k));
      const defaultStd = filterAssignableDefaults(targetRole);
      handleChange("permissions", normalizePermissionList([...preservedPrivileged, ...defaultStd]));
    }
  };

  const handleAvatarSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileValidationError('');
    const validation = validateImageFile(file);
    if (!validation.valid) {
      setFileValidationError(validation.error);
      if (e.target) e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      handleChange("avatar", reader.result);
    };
    reader.readAsDataURL(file);

    setIsUploading(true);
    try {
      const res = await uploadService.uploadFile(file, 'avatars');
      if (res.success && res.data?.url) {
        handleChange("avatar", res.data.url);
      }
    } catch (err) {
      console.warn("Avatar backend upload fallback to data URI:", err);
    } finally {
      setIsUploading(false);
    }
  };

  const handleRemoveAvatar = () => {
    handleChange("avatar", "");
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const availableRoles = [
    { value: "user", label: t('users.roleUser', 'User') },
    { value: "guide_editor", label: t('users.roleGuideEditor', 'Tourism Content Editor') },
    { value: "business_owner", label: t('users.roleBusinessOwner', 'Business Owner') },
    ...((isSuperAdmin || isEditingSelfAdmin) ? [{ value: "admin", label: t('users.roleAdmin', 'Admin') }] : []),
    ...(isSuperAdmin ? [{ value: "super_admin", label: t('users.roleSuperAdmin', 'Super Admin') }] : [])
  ];

  const standardModules = PERMISSION_MODULES.filter((m) => !m.privileged);
  const privilegedModules = PERMISSION_MODULES.filter((m) => m.privileged);

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-alert-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] border border-[var(--color-border-subtle-light)] dark:border-[var(--color-modal-border)] rounded-md shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh] animate-alert-popup"
        onClick={(e) => e.stopPropagation()}
      >
        
        {/* Header */}
        <div className="px-6 py-4 border-b border-[var(--color-border-subtle-light)] dark:border-[var(--color-modal-border)] bg-[var(--color-surface-hover-light)]/50 dark:bg-[var(--color-surface-hover-dark)]/30 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-md bg-[#003E83]/10 dark:bg-blue-500/10 flex items-center justify-center text-[#003E83] dark:text-blue-400 shrink-0">
              <UserPlus className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[var(--color-text-primary-light)] dark:text-[var(--color-white)]">
                {editingUser 
                  ? t('users.modalEditTitle', 'Edit User Account') 
                  : t('users.modalAddTitle', 'Create New User Account')}
              </h3>
              <p className="text-xs text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)]">
                {editingUser 
                  ? t('users.modalEditSubtitle', 'Update system role, profile details and permissions.') 
                  : t('users.modalAddSubtitle', 'Add a new user with assigned system role.')}
              </p>
            </div>
          </div>
        </div>

        {/* Content Body */}
        <form onSubmit={onSubmit} className="p-6 space-y-4 overflow-y-auto flex-1">

          {/* Super Admin Security Banner if unauthorized */}
          {isBlockedFromEditing && (
            <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 rounded-md flex items-start gap-2.5">
              <ShieldAlert className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="text-xs text-amber-800 dark:text-amber-300">
                <span className="font-bold block mb-0.5">{t('users.superAdminProtected', 'Super Admin Protected')}</span>
                {isEditingOtherAdmin
                  ? t('users.adminEditOtherAdminDenied', 'Administrators cannot modify other Administrator accounts.')
                  : t('users.superAdminProtectedMsg', 'Only Super Administrators can modify Super Admin accounts.')}
              </div>
            </div>
          )}

          {/* Avatar Upload */}
          <div className="flex items-center gap-4">
            <div className="relative w-16 h-16 rounded-md bg-[var(--color-info-bg)] dark:bg-[var(--color-info-dark-bg)] border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] overflow-hidden shrink-0 flex items-center justify-center">
              {data.avatar ? (
                <img src={data.avatar} alt="Avatar" className="w-full h-full object-cover" />
              ) : (
                <User className="w-8 h-8 text-[var(--color-info-text)] dark:text-[var(--color-info-dark-text)]" />
              )}
            </div>
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/jpg,image/webp"
                  onChange={handleAvatarSelect}
                  className="hidden"
                  disabled={isBlockedFromEditing}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isUploading || isBlockedFromEditing}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#003E83] hover:bg-[#002e62] text-white text-xs font-medium rounded-md transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Camera className="w-3.5 h-3.5" />
                  {isUploading ? t('users.uploading', 'Uploading...') : t('users.uploadPhoto', 'Upload Photo')}
                </button>
                {data.avatar && (
                  <button
                    type="button"
                    onClick={handleRemoveAvatar}
                    disabled={isBlockedFromEditing}
                    className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-md transition-colors cursor-pointer"
                    title={t('users.removePhoto', 'Remove Photo')}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
              <p className="text-[11px] text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)]">
                {t('users.avatarHelp', 'PNG, JPG, WEBP up to 5MB')}
              </p>
              {fileValidationError && (
                <p className="text-[11px] text-rose-500 flex items-center gap-1">
                  <AlertCircle className="w-3 h-3" /> {fileValidationError}
                </p>
              )}
            </div>
          </div>

          {/* Full Name & Email */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mb-1.5">
                {t('users.labelFullNameReq', 'Full Name *')}
              </label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type="text"
                  placeholder={t('users.placeholderFullName', 'e.g., Sophea Traveler')}
                  value={data.name || ""}
                  onChange={(e) => handleChange("name", e.target.value)}
                  disabled={isBlockedFromEditing}
                  className="w-full pl-9 pr-4 py-2.5 bg-[var(--color-bg-light)] dark:bg-[var(--color-input-dark-bg)] border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)]/70 rounded-md text-sm text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] focus:outline-none focus:ring-2 focus:ring-[var(--color-input)] transition-all disabled:opacity-50"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mb-1.5">
                {t('users.labelEmailReq', 'Email Address *')}
              </label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type="email"
                  placeholder={t('users.placeholderEmail', 'user@example.com')}
                  value={data.email || ""}
                  onChange={(e) => handleChange("email", e.target.value)}
                  disabled={isBlockedFromEditing}
                  className="w-full pl-9 pr-4 py-2.5 bg-[var(--color-bg-light)] dark:bg-[var(--color-input-dark-bg)] border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)]/70 rounded-md text-sm text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] focus:outline-none focus:ring-2 focus:ring-[var(--color-input)] transition-all disabled:opacity-50"
                  required
                />
              </div>
            </div>
          </div>

          {/* Phone Number & Location */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mb-1.5">
                {t('users.labelPhone', 'Phone Number')}
              </label>
              <div className="relative">
                <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type="text"
                  placeholder={t('users.placeholderPhone', '+855 12 345 678')}
                  value={data.phone || ""}
                  onChange={(e) => handleChange("phone", e.target.value)}
                  disabled={isBlockedFromEditing}
                  className="w-full pl-9 pr-4 py-2.5 bg-[var(--color-bg-light)] dark:bg-[var(--color-input-dark-bg)] border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)]/70 rounded-md text-sm text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] focus:outline-none focus:ring-2 focus:ring-[var(--color-input)] transition-all disabled:opacity-50"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mb-1.5">
                {t('users.labelLocationReq', 'Location / Province')}
              </label>
              <div className="relative">
                <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type="text"
                  placeholder={t('users.placeholderLocation', 'e.g., Phnom Penh')}
                  value={data.location || ""}
                  onChange={(e) => handleChange("location", e.target.value)}
                  disabled={isBlockedFromEditing}
                  className="w-full pl-9 pr-4 py-2.5 bg-[var(--color-bg-light)] dark:bg-[var(--color-input-dark-bg)] border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)]/70 rounded-md text-sm text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] focus:outline-none focus:ring-2 focus:ring-[var(--color-input)] transition-all disabled:opacity-50"
                />
              </div>
            </div>
          </div>

          {/* Password */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mb-1.5">
              {editingUser 
                ? t('users.labelPasswordEdit', 'New Password (Leave blank to keep current)') 
                : t('users.labelPasswordReq', 'Password *')}
            </label>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                type="password"
                placeholder={editingUser 
                  ? t('users.placeholderPasswordEdit', 'Enter new password if changing') 
                  : t('users.placeholderPassword', 'Enter password (min. 6 characters)')}
                value={data.password || ""}
                onChange={(e) => handleChange("password", e.target.value)}
                disabled={isBlockedFromEditing}
                className="w-full pl-9 pr-4 py-2.5 bg-[var(--color-bg-light)] dark:bg-[var(--color-input-dark-bg)] border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)]/70 rounded-md text-sm text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] focus:outline-none focus:ring-2 focus:ring-[var(--color-input)] transition-all disabled:opacity-50"
                required={!editingUser}
                minLength={editingUser ? undefined : 6}
              />
            </div>
          </div>

          {/* Role & Status */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mb-1.5">
                {t('users.labelRoleReq', 'System Role *')}
              </label>
              <div className="relative">
                <Shield className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                <select
                  value={normalizeRole(data.role) || "user"}
                  onChange={(e) => handleRoleChange(e.target.value)}
                  disabled={isBlockedFromEditing || (isEditingSelfAdmin && !isSuperAdmin)}
                  className="appearance-none w-full bg-[var(--color-bg-light)] dark:bg-[var(--color-input-dark-bg)] border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)]/70 rounded-md pl-9 pr-9 py-2.5 text-sm text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] focus:outline-none focus:ring-2 focus:ring-[var(--color-input)] cursor-pointer disabled:opacity-50"
                >
                  {availableRoles.map(role => (
                    <option key={role.value} value={role.value}>{role.label}</option>
                  ))}
                </select>
                <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
              </div>
              {!isSuperAdmin && (
                <p className="mt-1 text-[11px] text-amber-600 dark:text-amber-400">
                  {t('users.adminRoleLimitHint', 'Admin limit: Only Super Admin can assign Admin or Super Admin roles.')}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mb-1.5">
                {t('users.labelStatusReq', 'Account Status *')}
              </label>
              <div className="relative">
                <CheckCircle2 className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                <select
                  value={data.status || "Active"}
                  onChange={(e) => handleChange("status", e.target.value)}
                  disabled={isBlockedFromEditing}
                  className="appearance-none w-full bg-[var(--color-bg-light)] dark:bg-[var(--color-input-dark-bg)] border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)]/70 rounded-md pl-9 pr-9 py-2.5 text-sm text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] focus:outline-none focus:ring-2 focus:ring-[var(--color-input)] cursor-pointer disabled:opacity-50"
                >
                  <option value="Active">{t('users.statusActive', 'Active')}</option>
                  <option value="Inactive">{t('users.statusInactive', 'Inactive')}</option>
                  <option value="Suspended">{t('users.statusSuspended', 'Suspended')}</option>
                </select>
                <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
              </div>
            </div>
          </div>

          {/* Role Authorization & Permissions Checkboxes */}
          <div className="rounded-md border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] bg-[var(--color-surface-hover-light)]/40 dark:bg-[var(--color-input-dark-bg)]/40 p-4 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-[#003E83] dark:text-blue-400 shrink-0 mt-0.5" />
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-primary-light)] dark:text-[var(--color-white)]">
                      {t('users.roleAuthTitle', 'Role Authorization & Permissions')}
                    </h4>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-blue-50 text-[#003E83] dark:bg-blue-950/50 dark:text-blue-300 border border-blue-100 dark:border-blue-900/40">
                      {t('users.permsSelectedCount', '{count} of {total} allowed', {
                        count: currentPermissions.length,
                        total: ALL_PERMISSION_KEYS.length,
                      })}
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mt-0.5">
                    {t('users.roleAuthDesc', 'Tick the modules this account is authorized to access.')}
                  </p>
                </div>
              </div>

              {!isBlockedFromEditing && targetRole !== 'super_admin' && (
                <div className="flex items-center gap-1.5 text-[11px]">
                  <button
                    type="button"
                    onClick={handleSelectAllPermissions}
                    className="px-2 py-1 rounded-md border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] text-[#003E83] dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30 font-medium cursor-pointer transition-colors"
                  >
                    {t('users.btnSelectAll', 'Select All')}
                  </button>
                  <button
                    type="button"
                    onClick={handleResetRoleDefaults}
                    className="px-2 py-1 rounded-md border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] hover:bg-gray-100 dark:hover:bg-zinc-800 font-medium cursor-pointer transition-colors"
                  >
                    {t('users.btnRoleDefaults', 'Role Defaults')}
                  </button>
                  <button
                    type="button"
                    onClick={handleClearPermissions}
                    className="px-2 py-1 rounded-md border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 font-medium cursor-pointer transition-colors"
                  >
                    {t('users.btnClearAll', 'Clear')}
                  </button>
                </div>
              )}
            </div>

            {targetRole === 'super_admin' && (
              <div className="px-3 py-2 rounded-md bg-purple-50 dark:bg-purple-950/30 border border-purple-200/80 dark:border-purple-800/50 text-[11px] text-purple-800 dark:text-purple-300">
                {t('users.roleAuthSuperAdminNote', 'Super Admin accounts automatically have unrestricted access to all modules.')}
              </div>
            )}

            {!isSuperAdmin && targetRole !== 'super_admin' && (
              <div className="px-3 py-2 rounded-md bg-amber-50 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/50 text-[11px] text-amber-800 dark:text-amber-300">
                {t('users.roleAuthAdminLimitNote', 'Admin Limit: You can assign standard modules only. Privileged modules require Super Admin.')}
              </div>
            )}

            {/* Standard Modules */}
            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)]">
                {t('users.standardModulesTitle', 'Standard Modules')}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {standardModules.map((mod) => {
                  const checked = currentPermissions.includes(mod.key);
                  const editable = canToggleModule(mod);
                  return (
                    <label
                      key={mod.key}
                      className={`flex items-center gap-2.5 px-2.5 py-2 rounded-md border text-xs transition-colors select-none ${
                        checked
                          ? 'bg-blue-50/70 dark:bg-blue-950/30 border-blue-200 dark:border-blue-800/60 text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] font-medium'
                          : 'bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)]'
                      } ${editable ? 'cursor-pointer hover:border-[#003E83]/50' : 'opacity-65 cursor-not-allowed'}`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={!editable}
                        onChange={() => handleTogglePermission(mod)}
                        className="w-4 h-4 rounded border-gray-300 text-[#003E83] focus:ring-[#003E83] accent-[#003E83] cursor-pointer disabled:cursor-not-allowed"
                      />
                      <span className="truncate">{t(mod.i18nKey, mod.label)}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Privileged Modules */}
            <div className="space-y-2 pt-2 border-t border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)]">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)]">
                  {t('users.privilegedModulesTitle', 'Privileged Modules (Super Admin Only)')}
                </p>
                {!isSuperAdmin && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300">
                    <Lock className="w-2.5 h-2.5" />
                    {t('users.superAdminOnlyBadge', 'Super Admin Only')}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {privilegedModules.map((mod) => {
                  const checked = currentPermissions.includes(mod.key);
                  const editable = canToggleModule(mod);
                  return (
                    <label
                      key={mod.key}
                      className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-md border text-xs transition-colors select-none ${
                        checked
                          ? 'bg-purple-50/70 dark:bg-purple-950/30 border-purple-200 dark:border-purple-800/60 text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] font-medium'
                          : 'bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)]'
                      } ${editable ? 'cursor-pointer hover:border-purple-500/50' : 'opacity-60 cursor-not-allowed'}`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={!editable}
                          onChange={() => handleTogglePermission(mod)}
                          className="w-4 h-4 rounded border-gray-300 text-[#003E83] focus:ring-[#003E83] accent-[#003E83] cursor-pointer disabled:cursor-not-allowed"
                        />
                        <span className="truncate">{t(mod.i18nKey, mod.label)}</span>
                      </span>
                      {!isSuperAdmin && <Lock className="w-3 h-3 text-gray-400 shrink-0" />}
                    </label>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-3 pt-4 border-t border-[var(--color-border-subtle-light)] dark:border-[var(--color-modal-border)]">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 px-4 rounded-md border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] hover:bg-[var(--color-surface-hover-light)] dark:hover:bg-[var(--color-surface-hover-dark)] font-medium text-sm transition-colors text-center cursor-pointer"
            >
              {t('users.btnCancel', 'Cancel')}
            </button>
            <button
              type="submit"
              disabled={isUploading || isBlockedFromEditing}
              className="flex-1 py-2.5 px-4 rounded-md bg-[#003E83] hover:bg-[#002e62] active:scale-[0.98] text-white font-medium text-sm transition-all text-center cursor-pointer disabled:opacity-50 shadow-xs flex items-center justify-center gap-1.5"
            >
              {isUploading ? (
                t('users.uploading', 'Uploading...')
              ) : editingUser ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>{t('users.btnSaveChanges', 'Save Changes')}</span>
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" />
                  <span>{t('users.btnCreateUser', 'Create User')}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
