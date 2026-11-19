import React, { useState, useEffect, useCallback } from 'react';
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
  Search
} from 'lucide-react';
import businessOwnerService from '../../services/businessOwnerService';
import { useAlert } from '../../context/AlertContext';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import EmptyState from '../../components/common/EmptyState';
import Badge from '../../components/common/Badge';
import ModalPortal from '../../components/common/ModalPortal';
import { setPageTitle } from '../../utils/PagesTitle';

const ROLE_OPTIONS = [
  { value: 'manager', label: 'Business Manager', icon: ShieldCheck, color: 'text-indigo-600' },
  { value: 'tour_guide', label: 'Tour Guide', icon: Compass, color: 'text-emerald-600' },
  { value: 'driver', label: 'Driver / Chauffeur', icon: Car, color: 'text-amber-600' },
  { value: 'hotel_staff', label: 'Hotel / Front Desk', icon: Hotel, color: 'text-blue-600' },
  { value: 'restaurant_staff', label: 'Restaurant / Dining Staff', icon: Utensils, color: 'text-rose-600' },
  { value: 'booking_manager', label: 'Booking Coordinator', icon: UserCheck, color: 'text-cyan-600' },
  { value: 'finance_staff', label: 'Finance & Payouts', icon: DollarSign, color: 'text-purple-600' },
];

const PERMISSION_OPTIONS = [
  { key: 'manage_bookings', label: 'Manage & Confirm Bookings' },
  { key: 'check_in_guests', label: 'Scan & Check-in QR Passes' },
  { key: 'view_finances', label: 'View Revenue & Request Payouts' },
  { key: 'manage_services', label: 'Edit Services & Listings' },
  { key: 'assign_tasks', label: 'Assign Staff to Bookings' },
];

export default function Staff() {
  const { showSuccess, showError, showConfirm } = useAlert();

  const [staffList, setStaffList] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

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

  const fetchStaff = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await businessOwnerService.getStaff();
      if (res?.success) {
        setStaffList(res.data?.members || res.data || []);
      } else {
        setStaffList([]);
      }
    } catch (err) {
      console.error('Failed to fetch staff:', err);
      setStaffList([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStaff();
  }, [fetchStaff]);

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
    setBusinessRole(staff.business_role || 'tour_guide');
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

    setIsSubmitting(true);
    try {
      const payload = {
        name: name.trim(),
        email: email.trim() || undefined,
        phone: phone.trim() || undefined,
        business_role: businessRole,
        permissions: selectedPermissions,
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

  const filteredStaff = staffList.filter((s) => {
    const sName = (s.user?.name || s.name || '').toLowerCase();
    const sEmail = (s.user?.email || s.email || '').toLowerCase();
    const sRole = (s.business_role || '').toLowerCase();
    const term = searchTerm.toLowerCase();
    return sName.includes(term) || sEmail.includes(term) || sRole.includes(term);
  });

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="text-xs font-semibold text-[#002D62] dark:text-blue-400 uppercase tracking-wider mb-1">
            Human Resources & Operations
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
            Staff & Team Management
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-zinc-400 mt-1">
            Manage your operational team, assign roles (guides, drivers, reception), and control permissions.
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenAdd}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-sm bg-[#002D62] hover:bg-[#001f44] text-white text-xs font-bold shadow-sm transition self-start sm:self-auto cursor-pointer"
        >
          <UserPlus size={15} />
          <span>Add Staff Member</span>
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
        <div className="p-5 rounded-sm bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 shadow-xs">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-bold uppercase tracking-wider">Total Active Staff</span>
            <Users size={18} className="text-[#002D62] dark:text-blue-400" />
          </div>
          <div className="mt-2 text-2xl font-black text-slate-900 dark:text-white">
            {staffList.length}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">Ready for operational assignments</div>
        </div>

        <div className="p-5 rounded-sm bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 shadow-xs">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-bold uppercase tracking-wider">Guides & Drivers</span>
            <Compass size={18} className="text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-black text-slate-900 dark:text-white">
            {staffList.filter((s) => s.business_role === 'tour_guide' || s.business_role === 'driver').length}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">Field operations & tour transfers</div>
        </div>

        <div className="p-5 rounded-sm bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 shadow-xs">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-bold uppercase tracking-wider">Venue & Front Desk</span>
            <Hotel size={18} className="text-blue-600" />
          </div>
          <div className="mt-2 text-2xl font-black text-slate-900 dark:text-white">
            {staffList.filter((s) => s.business_role === 'hotel_staff' || s.business_role === 'restaurant_staff' || s.business_role === 'manager').length}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">Hospitality, reception & dining</div>
        </div>
      </div>

      {/* Staff Search Filter */}
      <div className="flex items-center justify-between gap-4">
        <div className="relative w-full max-w-sm">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search staff by name, email, or role..."
            className="w-full pl-9 pr-3 py-2 rounded-sm bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#002D62]"
          />
        </div>
      </div>

      {/* Staff Table */}
      {isLoading ? (
        <LoadingSpinner text="Loading your staff roster..." />
      ) : filteredStaff.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No staff members found"
          description="You have not added any operational staff to this business yet."
          action={
            <button
              type="button"
              onClick={handleOpenAdd}
              className="px-4 py-2 rounded-sm bg-[#002D62] text-white text-xs font-bold shadow-sm"
            >
              Add First Staff Member
            </button>
          }
        />
      ) : (
        <div className="rounded-sm bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-zinc-800/80 text-[10px] font-bold text-slate-500 uppercase border-b border-slate-200 dark:border-zinc-800">
                <tr>
                  <th className="px-5 py-3">Employee Name</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Contact</th>
                  <th className="px-4 py-3">Permissions</th>
                  <th className="px-4 py-3 text-center">Status</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                {filteredStaff.map((staff) => {
                  const roleObj = ROLE_OPTIONS.find((r) => r.value === staff.business_role) || ROLE_OPTIONS[0];
                  const Icon = roleObj.icon;
                  const staffName = staff.user?.name || staff.name || 'Staff Member';
                  const staffEmail = staff.user?.email || staff.email || 'N/A';
                  const staffPhone = staff.user?.phone || staff.phone || 'N/A';

                  return (
                    <tr key={staff.id} className="hover:bg-slate-50/50 dark:hover:bg-zinc-800/50 transition">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 flex items-center justify-center font-bold text-xs uppercase">
                            {staffName.charAt(0)}
                          </div>
                          <div>
                            <div className="font-bold text-slate-900 dark:text-white">{staffName}</div>
                            <div className="text-[11px] text-slate-400 flex items-center gap-1 mt-0.5">
                              <Mail size={11} /> {staffEmail}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-slate-100 dark:bg-zinc-800 text-slate-800 dark:text-zinc-200 font-semibold text-[11px]">
                          <Icon size={12} className={roleObj.color} />
                          <span>{roleObj.label}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-slate-600 dark:text-zinc-400">
                        <div className="flex items-center gap-1">
                          <Phone size={11} className="text-slate-400" />
                          <span>{staffPhone}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap gap-1 max-w-xs">
                          {Array.isArray(staff.permissions) && staff.permissions.length > 0 ? (
                            staff.permissions.map((perm) => (
                              <span
                                key={perm}
                                className="px-1.5 py-0.5 rounded text-[9px] font-medium bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-400 border border-blue-200/50 dark:border-blue-900/50"
                              >
                                {perm.replace(/_/g, ' ')}
                              </span>
                            ))
                          ) : (
                            <span className="text-[11px] text-slate-400 italic">Standard Access</span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-center">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400">
                          Active
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(staff)}
                            className="p-1.5 rounded-sm hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-500 hover:text-slate-900 dark:hover:text-white transition cursor-pointer"
                            title="Edit Role & Permissions"
                          >
                            <Edit3 size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteStaff(staff.id, staffName)}
                            className="p-1.5 rounded-sm hover:bg-red-50 dark:hover:bg-red-950/40 text-red-500 hover:text-red-700 transition cursor-pointer"
                            title="Remove Staff"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add / Edit Staff Modal */}
      {isModalOpen && (
        <ModalPortal onClose={() => setIsModalOpen(false)}>
          <div className="fixed inset-0 z-[9990] flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm animate-alert-backdrop">
          <div className="w-full max-w-lg rounded-sm bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-800/40">
              <div className="flex items-center gap-2">
                <Users size={18} className="text-[#002D62] dark:text-blue-400" />
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  {editingStaff ? 'Edit Staff Member' : 'Add New Staff Member'}
                </h3>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1 rounded-sm text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto flex-1 text-xs">
              <div>
                <label className="block font-bold text-slate-700 dark:text-zinc-300 mb-1">
                  Full Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Sokha Chan"
                  className="w-full px-3 py-2 rounded-sm bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#002D62]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-zinc-300 mb-1">
                    Email Address
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="staff@example.com"
                    className="w-full px-3 py-2 rounded-sm bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#002D62]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-zinc-300 mb-1">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+855 12 345 678"
                    className="w-full px-3 py-2 rounded-sm bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#002D62]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-zinc-300 mb-1">
                  Operational Business Role
                </label>
                <select
                  value={businessRole}
                  onChange={(e) => setBusinessRole(e.target.value)}
                  className="w-full px-3 py-2 rounded-sm bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#002D62]"
                >
                  {ROLE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-zinc-300 mb-2">
                  Assigned Operational Permissions
                </label>
                <div className="space-y-2 p-3 bg-slate-50 dark:bg-zinc-800 rounded-sm border border-slate-200 dark:border-zinc-700">
                  {PERMISSION_OPTIONS.map((perm) => (
                    <label key={perm.key} className="flex items-center gap-2 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={selectedPermissions.includes(perm.key)}
                        onChange={() => handleTogglePermission(perm.key)}
                        className="rounded text-[#002D62] focus:ring-[#002D62]"
                      />
                      <span className="text-slate-800 dark:text-zinc-200">{perm.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-zinc-800 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-sm text-xs font-semibold text-slate-600 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 rounded-sm bg-[#002D62] hover:bg-[#001f44] text-white text-xs font-bold transition shadow-xs disabled:opacity-50 cursor-pointer"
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
