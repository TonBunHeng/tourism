import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useOutletContext } from 'react-router-dom';
import { 
  Users, 
  UserPlus, 
  ShieldCheck, 
  UserCheck, 
  Trash2, 
  Edit3, 
  CheckCircle2, 
  X, 
  Compass, 
  Car, 
  Hotel, 
  Utensils, 
  DollarSign, 
  Phone, 
  Mail,
  Search,
  RefreshCw,
  ChevronDown
} from 'lucide-react';
import businessOwnerService from '../../services/businessOwnerService';
import { useAlert } from '../../context/AlertContext';
import LoadingSpinner, { CircularSpinner } from '../../components/common/LoadingSpinner';
import EmptyState from '../../components/common/EmptyState';
import Badge from '../../components/common/Badge';
import ModalPortal from '../../components/common/ModalPortal';
import TableActionGroup from '../../components/common/TableActionGroup';
import { setPageTitle } from '../../utils/PagesTitle';
import useRealtimeSync from '../../hooks/useRealtimeSync';

const ROLE_OPTIONS = [
  { value: 'business_manager', label: 'Business Manager', icon: ShieldCheck, color: 'text-indigo-600 dark:text-indigo-400' },
  { value: 'tour_guide', label: 'Tour Guide', icon: Compass, color: 'text-emerald-600 dark:text-emerald-400' },
  { value: 'driver', label: 'Driver / Chauffeur', icon: Car, color: 'text-amber-600 dark:text-amber-400' },
  { value: 'hotel_staff', label: 'Hotel / Front Desk', icon: Hotel, color: 'text-blue-600 dark:text-blue-400' },
  { value: 'restaurant_staff', label: 'Restaurant / Dining Staff', icon: Utensils, color: 'text-rose-600 dark:text-rose-400' },
  { value: 'booking_manager', label: 'Booking Coordinator', icon: UserCheck, color: 'text-cyan-600 dark:text-cyan-400' },
  { value: 'finance_staff', label: 'Finance & Payouts', icon: DollarSign, color: 'text-purple-600 dark:text-purple-400' },
];

const getStaffRole = (staff) => {
  const role = staff?.business_role || staff?.role || 'tour_guide';
  return role === 'manager' ? 'business_manager' : role;
};

const PERMISSION_OPTIONS = [
  { key: 'manage_bookings', label: 'Manage & Confirm Bookings' },
  { key: 'check_in_guests', label: 'Scan & Check-in QR Passes' },
  { key: 'view_finances', label: 'View Revenue & Request Payouts' },
  { key: 'manage_services', label: 'Edit Services & Listings' },
  { key: 'assign_tasks', label: 'Assign Staff to Bookings' },
];

export default function Staff() {
  const { selectedBusiness } = useOutletContext() || {};
  const { showSuccess, showError, showConfirm } = useAlert();

  const [staffList, setStaffList] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState('');

  // Add / Edit Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [businessRole, setBusinessRole] = useState('tour_guide');
  const [selectedPermissions, setSelectedPermissions] = useState(['check_in_guests']);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    setPageTitle('Staff & Team Management');
  }, []);

  const fetchStaff = useCallback(async (isManual = false, isSilent = false) => {
    if (isManual) setIsRefreshing(true);
    else if (!isSilent) setIsLoading(true);
    try {
      const params = selectedBusiness?.id ? { business_id: selectedBusiness.id } : {};
      const res = await businessOwnerService.getStaff(params);
      if (res?.success) {
        const members = res.data?.members ?? res.data?.staff ?? res.members ?? res.staff ?? res.data;
        setStaffList(Array.isArray(members) ? members : []);
      } else {
        setStaffList([]);
      }
    } catch (err) {
      console.error('Failed to fetch staff:', err);
      setStaffList([]);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [selectedBusiness?.id]);

  useEffect(() => {
    fetchStaff();
  }, [fetchStaff]);

  useRealtimeSync(
    () => fetchStaff(false, true),
    15000,
    ['business_updated', 'user_updated']
  );

  const handleOpenAdd = () => {
    setEditingStaff(null);
    setName('');
    setEmail('');
    setPhone('');
    setBusinessRole('tour_guide');
    setSelectedPermissions(['check_in_guests']);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (staff) => {
    setEditingStaff(staff);
    setName(staff.user?.name || staff.name || '');
    setEmail(staff.user?.email || staff.email || '');
    setPhone(staff.user?.phone || staff.phone || '');
    setBusinessRole(getStaffRole(staff));
    setSelectedPermissions(Array.isArray(staff.permissions) ? staff.permissions : ['check_in_guests']);
    setIsModalOpen(true);
  };

  const handleTogglePermission = (key) => {
    setSelectedPermissions((prev) =>
      prev.includes(key) ? prev.filter((p) => p !== key) : [...prev, key]
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim()) {
      showError('Please enter the employee name.');
      return;
    }
    if (!editingStaff && !email.trim()) {
      showError('Please enter the employee email address.');
      return;
    }
    if (!editingStaff && !selectedBusiness?.id) {
      showError('Please select or create a business first.');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        name: name.trim(),
        email: email.trim() || undefined,
        phone: phone.trim() || undefined,
        role: businessRole,
        business_role: businessRole,
        permissions: selectedPermissions,
        ...(!editingStaff && selectedBusiness?.id ? { business_id: selectedBusiness.id } : {}),
      };

      if (editingStaff) {
        const res = await businessOwnerService.updateStaff(editingStaff.id, payload);
        if (res?.success) {
          showSuccess('Staff member updated successfully.');
          setIsModalOpen(false);
          fetchStaff();
        } else {
          showError(res?.message || 'Failed to update staff member.');
        }
      } else {
        const res = await businessOwnerService.addStaff(payload);
        if (res?.success) {
          showSuccess('Staff member added to your business team.');
          setIsModalOpen(false);
          fetchStaff();
        } else {
          showError(res?.message || 'Failed to add staff member.');
        }
      }
    } catch (err) {
      showError(err?.message || 'An error occurred while saving staff details.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteStaff = async (id, staffName) => {
    const confirmed = await showConfirm({
      title: 'Remove Staff Member',
      message: `Are you sure you want to remove "${staffName}" from your business roster?`,
      confirmText: 'Yes, Remove Staff',
      type: 'danger',
    });

    if (!confirmed) return;

    try {
      const res = await businessOwnerService.deleteStaff(id);
      if (res?.success) {
        showSuccess('Staff member removed.');
        fetchStaff();
      } else {
        showError(res?.message || 'Failed to remove staff member.');
      }
    } catch (err) {
      showError(err?.message || 'Unable to delete staff member.');
    }
  };

  const filteredStaff = useMemo(() => {
    return staffList.filter((s) => {
      const sName = (s.user?.name || s.name || '').toLowerCase();
      const sEmail = (s.user?.email || s.email || '').toLowerCase();
      const role = getStaffRole(s);
      const sRole = role.toLowerCase();
      const term = searchTerm.toLowerCase();
      const matchesSearch = !term || sName.includes(term) || sEmail.includes(term) || sRole.includes(term);
      const matchesRole = !roleFilter || role === roleFilter;
      return matchesSearch && matchesRole;
    });
  }, [staffList, searchTerm, roleFilter]);

  const statsList = useMemo(() => {
    return [
      {
        title: 'Total Active Staff',
        value: staffList.length,
        subtext: 'Ready for operational assignments',
        icon: Users,
        color: 'text-blue-600 dark:text-blue-400',
        bg: 'bg-blue-50 dark:bg-blue-950/40',
      },
      {
        title: 'Guides & Drivers',
        value: staffList.filter((s) => {
          const role = getStaffRole(s);
          return role === 'tour_guide' || role === 'driver';
        }).length,
        subtext: 'Field operations & tour transfers',
        icon: Compass,
        color: 'text-emerald-600 dark:text-emerald-400',
        bg: 'bg-emerald-50 dark:bg-emerald-950/40',
      },
      {
        title: 'Venue & Front Desk',
        value: staffList.filter((s) => {
          const role = getStaffRole(s);
          return role === 'hotel_staff' || role === 'restaurant_staff' || role === 'business_manager';
        }).length,
        subtext: 'Hospitality, reception & dining',
        icon: Hotel,
        color: 'text-purple-600 dark:text-purple-400',
        bg: 'bg-purple-50 dark:bg-purple-950/40',
      },
    ];
  }, [staffList]);

  return (
    <div className="flex flex-col">
      {/* Page Header (matching tourism-admin standard) */}
      <div className="mb-6 md:mb-8">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white tracking-tight">
              Staff & Team Management
            </h1>
            <p className="text-xs sm:text-sm text-gray-500 dark:text-zinc-400 mt-1">
              Manage your operational team, assign roles (guides, drivers, reception), and control permissions.
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0 self-start sm:self-auto">
            <button
              type="button"
              onClick={handleOpenAdd}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#003E83] hover:bg-[#002e62] text-white text-xs sm:text-sm font-medium shadow-xs transition-colors cursor-pointer"
            >
              <UserPlus size={15} />
              <span>Add Staff Member</span>
            </button>
          </div>
        </div>
      </div>

      {/* KPI Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 mb-6 sm:mb-8">
        {statsList.map((stat, idx) => {
          const Icon = stat.icon;
          return (
            <div
              key={idx}
              className="bg-white dark:bg-zinc-900 rounded-md p-4 shadow-xs border border-gray-200 dark:border-zinc-800 flex flex-col justify-between"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs text-gray-500 dark:text-zinc-400 font-medium truncate">
                    {stat.title}
                  </p>
                  <p className="text-lg md:text-xl font-bold text-gray-900 dark:text-white mt-1 tracking-tight">
                    {stat.value}
                  </p>
                </div>
                <div className={`p-2 rounded-md shrink-0 ${stat.bg}`}>
                  <Icon className={`w-4 h-4 md:w-5 md:h-5 ${stat.color}`} />
                </div>
              </div>
              <div className="flex items-center justify-between mt-2 pt-2 border-t border-gray-100 dark:border-zinc-800">
                <p className="text-[11px] text-gray-500 dark:text-zinc-400 truncate">
                  {stat.subtext}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Filter Toolbar (matching tourism-admin standard) */}
      <div className="bg-white dark:bg-zinc-900 p-3 sm:p-4 rounded-md border border-gray-200 dark:border-zinc-800 shadow-xs mb-4">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-zinc-500 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search staff by name, email, or role..."
              className="w-full pl-9 pr-8 py-1.5 rounded-md border border-gray-200 dark:border-zinc-700 bg-gray-50 dark:bg-zinc-800 text-xs sm:text-sm text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-zinc-500 focus:outline-none focus:ring-1 focus:ring-[#003E83] dark:focus:ring-blue-500 transition"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-zinc-200 cursor-pointer"
                aria-label="Clear search"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <div className="relative">
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                className="appearance-none pl-3 pr-8 py-1.5 rounded-md border border-gray-200 dark:border-zinc-700 bg-gray-50 dark:bg-zinc-800 text-xs sm:text-sm text-gray-700 dark:text-zinc-200 focus:outline-none focus:ring-1 focus:ring-[#003E83] dark:focus:ring-blue-500 cursor-pointer transition"
              >
                <option value="">All Operational Roles</option>
                {ROLE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <ChevronDown size={14} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 dark:text-zinc-500" />
            </div>
            {roleFilter && (
              <button
                type="button"
                onClick={() => setRoleFilter('')}
                className="p-1.5 rounded-md text-gray-400 dark:text-zinc-500 hover:text-gray-600 dark:hover:text-zinc-200 hover:bg-gray-100 dark:hover:bg-zinc-800 transition cursor-pointer"
                title="Clear role filter"
              >
                <X size={14} />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Staff Table */}
      {isLoading ? (
        <div className="py-16">
          <LoadingSpinner text="Retrieving operational staff roster..." />
        </div>
      ) : filteredStaff.length === 0 ? (
        <EmptyState
          icon={Users}
          title={searchTerm || roleFilter ? "No staff members match current filter" : "No staff members recorded"}
          description={
            searchTerm || roleFilter 
              ? "Try clearing search keywords or resetting role filters." 
              : "You have not added any operational staff to this business roster yet."
          }
          action={
            !searchTerm && !roleFilter ? (
              <button
                type="button"
                onClick={handleOpenAdd}
                className="px-3.5 py-2 rounded-md bg-[#003E83] hover:bg-[#002e62] text-white text-xs font-medium shadow-xs transition-colors cursor-pointer"
              >
                Add First Staff Member
              </button>
            ) : null
          }
        />
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-gray-900 dark:text-white tracking-tight">
              Staff Roster
            </h2>
            <span className="text-xs text-gray-500 dark:text-zinc-400 font-medium">
              {filteredStaff.length} member{filteredStaff.length !== 1 ? 's' : ''}
            </span>
          </div>

          <div className="rounded-md bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-gray-50/80 dark:bg-zinc-800/60 text-gray-500 dark:text-zinc-400 font-semibold border-b border-gray-200 dark:border-zinc-800 uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="py-3 px-4 sm:px-6 whitespace-nowrap">Employee Name</th>
                  <th className="py-3 px-4 whitespace-nowrap">Role</th>
                  <th className="py-3 px-4 whitespace-nowrap">Contact</th>
                  <th className="py-3 px-4 whitespace-nowrap">Permissions</th>
                  <th className="py-3 px-4 text-center whitespace-nowrap">Status</th>
                  <th className="py-3 px-4 sm:px-6 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-zinc-800 text-gray-700 dark:text-zinc-300">
                {filteredStaff.map((staff) => {
                  const staffRole = getStaffRole(staff);
                  const roleObj = ROLE_OPTIONS.find((r) => r.value === staffRole) || ROLE_OPTIONS[0];
                  const Icon = roleObj.icon;
                  const staffName = staff.user?.name || staff.name || 'Staff Member';
                  const staffEmail = staff.user?.email || staff.email || 'N/A';
                  const staffPhone = staff.user?.phone || staff.phone || 'N/A';

                  return (
                    <tr key={staff.id} className="hover:bg-gray-50/70 dark:hover:bg-zinc-800/50 transition-colors">
                      <td className="py-3.5 px-4 sm:px-6">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-gray-100 dark:bg-zinc-800 text-gray-700 dark:text-zinc-300 flex items-center justify-center font-bold text-xs uppercase shrink-0">
                            {staffName.charAt(0)}
                          </div>
                          <div className="min-w-0">
                            <div className="font-semibold text-gray-900 dark:text-white truncate">{staffName}</div>
                            <div className="text-[11px] text-gray-400 dark:text-zinc-500 flex items-center gap-1 mt-0.5 truncate">
                              <Mail size={11} className="shrink-0" /> <span className="truncate">{staffEmail}</span>
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-gray-100 dark:bg-zinc-800 text-gray-800 dark:text-zinc-200 font-medium text-[11px]">
                          <Icon size={12} className={roleObj.color} />
                          <span>{roleObj.label}</span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-gray-600 dark:text-zinc-400">
                        <div className="flex items-center gap-1.5 text-xs font-mono">
                          <Phone size={12} className="text-gray-400 shrink-0" />
                          <span>{staffPhone}</span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex flex-wrap gap-1 max-w-xs">
                          {Array.isArray(staff.permissions) && staff.permissions.length > 0 ? (
                            staff.permissions.map((perm) => (
                              <span
                                key={perm}
                                className="px-1.5 py-0.5 rounded-md text-[10px] font-medium bg-blue-50 dark:bg-blue-950/40 text-[#003E83] dark:text-blue-300 border border-blue-200/60 dark:border-blue-900/40"
                              >
                                {perm.replace(/_/g, ' ')}
                              </span>
                            ))
                          ) : (
                            <span className="text-[11px] text-gray-400 dark:text-zinc-500 italic">Standard Access</span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <Badge variant="success" size="xs">Active</Badge>
                      </td>
                      <td className="py-3.5 px-4 sm:px-6 text-right whitespace-nowrap">
                        <TableActionGroup
                          actions={[
                            {
                              key: 'edit',
                              label: 'Edit Role & Permissions',
                              icon: Edit3,
                              tone: 'blue',
                              onClick: () => handleOpenEdit(staff),
                            },
                            {
                              key: 'delete',
                              label: 'Remove Staff',
                              icon: Trash2,
                              tone: 'danger',
                              menuTone: 'danger',
                              onClick: () => handleDeleteStaff(staff.id, staffName),
                            },
                          ]}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </div>
        </div>
      )}

      {/* Add / Edit Staff Modal */}
      {isModalOpen && (
        <ModalPortal onClose={() => setIsModalOpen(false)}>
          <div
            onClick={() => setIsModalOpen(false)}
            className="fixed inset-0 z-[9990] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-alert-backdrop"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg rounded-md bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col animate-alert-popup"
            >
              <div className="flex items-center justify-between gap-2 px-5 py-3.5 border-b border-gray-200 dark:border-zinc-800">
                <div className="flex items-center gap-2 min-w-0">
                  <Users size={16} className="text-[#003E83] dark:text-blue-400 shrink-0" />
                  <h3 className="text-base font-bold text-gray-900 dark:text-white truncate">
                    {editingStaff ? 'Edit Staff Member' : 'Add New Staff Member'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="p-1.5 rounded-md text-gray-400 dark:text-zinc-500 hover:text-gray-600 dark:hover:text-zinc-200 hover:bg-gray-100 dark:hover:bg-zinc-800 transition cursor-pointer shrink-0"
                  aria-label="Close staff modal"
                >
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="p-5 space-y-3.5 overflow-y-auto flex-1 text-xs">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 dark:text-zinc-300 mb-1">
                    Full Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Sokha Chan"
                    className="w-full px-3 py-1.5 rounded-md bg-gray-50 dark:bg-zinc-800 border border-gray-200 dark:border-zinc-700 text-xs sm:text-sm text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-zinc-500 focus:outline-none focus:ring-1 focus:ring-[#003E83] dark:focus:ring-blue-500 transition"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-zinc-300 mb-1">
                      Email Address {!editingStaff && <span className="text-red-500">*</span>}
                    </label>
                    <input
                      type="email"
                      required={!editingStaff}
                      disabled={Boolean(editingStaff)}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="staff@example.com"
                      className="w-full px-3 py-1.5 rounded-md bg-gray-50 dark:bg-zinc-800 border border-gray-200 dark:border-zinc-700 text-xs sm:text-sm text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-zinc-500 focus:outline-none focus:ring-1 focus:ring-[#003E83] dark:focus:ring-blue-500 transition disabled:opacity-60 disabled:cursor-not-allowed"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-zinc-300 mb-1">
                      Phone Number
                    </label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+855 12 345 678"
                      className="w-full px-3 py-1.5 rounded-md bg-gray-50 dark:bg-zinc-800 border border-gray-200 dark:border-zinc-700 text-xs sm:text-sm text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-zinc-500 focus:outline-none focus:ring-1 focus:ring-[#003E83] dark:focus:ring-blue-500 transition"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 dark:text-zinc-300 mb-1">
                    Operational Business Role
                  </label>
                  <div className="relative">
                    <select
                      value={businessRole}
                      onChange={(e) => setBusinessRole(e.target.value)}
                      className="appearance-none w-full pl-3 pr-8 py-1.5 rounded-md bg-gray-50 dark:bg-zinc-800 border border-gray-200 dark:border-zinc-700 text-xs sm:text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-[#003E83] dark:focus:ring-blue-500 cursor-pointer transition"
                    >
                      {ROLE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <ChevronDown size={14} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 dark:text-zinc-500" />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 dark:text-zinc-300 mb-2">
                    Assigned Operational Permissions
                  </label>
                  <div className="space-y-2 p-3 bg-gray-50 dark:bg-zinc-800 rounded-md border border-gray-200 dark:border-zinc-700">
                    {PERMISSION_OPTIONS.map((perm) => (
                      <label key={perm.key} className="flex items-center gap-2 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={selectedPermissions.includes(perm.key)}
                          onChange={() => handleTogglePermission(perm.key)}
                          className="rounded-md text-[#003E83] focus:ring-[#003E83] dark:focus:ring-blue-500 cursor-pointer"
                        />
                        <span className="text-gray-800 dark:text-zinc-200 text-xs">{perm.label}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="pt-3 border-t border-gray-200 dark:border-zinc-800 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-3.5 py-1.5 rounded-md text-xs font-medium text-gray-700 dark:text-zinc-300 hover:bg-gray-100 dark:hover:bg-zinc-800 border border-gray-200 dark:border-zinc-700 transition cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="px-4 py-1.5 rounded-md bg-[#003E83] hover:bg-[#002e62] text-white text-xs font-medium transition shadow-xs disabled:opacity-50 cursor-pointer"
                  >
                    {isSubmitting ? 'Saving...' : editingStaff ? 'Update Member' : 'Add Staff Member'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
}
