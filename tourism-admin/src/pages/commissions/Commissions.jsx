import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Percent,
  Plus,
  Edit3,
  RefreshCw,
  CheckCircle2,
  X,
  Building2,
  DollarSign,
  TrendingUp,
  ShieldCheck,
  Tag,
  Sliders,
  Layers
} from 'lucide-react';
import commissionService from '../../services/commissionService';
import { useAlert } from '../../context/AlertContext';

export default function Commissions() {
  const { showSuccess, showError } = useAlert();

  const [commissions, setCommissions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Add / Edit Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRule, setEditingRule] = useState(null);
  const [categoryName, setCategoryName] = useState('');
  const [ratePercent, setRatePercent] = useState('10.0');
  const [description, setDescription] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchCommissions = useCallback(async (isManual = false) => {
    if (isManual) setIsRefreshing(true);
    else setLoading(true);

    try {
      const res = await commissionService.getCommissions();
      const list = res?.data?.settings || res?.data || [];
      setCommissions(Array.isArray(list) ? list : []);
    } catch (err) {
      console.error('Failed to load commission settings:', err);
      showError('Failed to retrieve commission configurations.');
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  }, [showError]);

  useEffect(() => {
    fetchCommissions();
  }, [fetchCommissions]);

  // Statistics calculation
  const statsList = useMemo(() => {
    const totalCount = commissions.length;
    const defaultRule = commissions.find((c) => c.scope === 'platform_default');
    const defaultRate = defaultRule ? Number(defaultRule.rate_percentage || 10).toFixed(1) : '10.0';
    const categoryCount = commissions.filter((c) => c.scope === 'category').length;
    const avgRate = totalCount > 0
      ? (commissions.reduce((acc, c) => acc + Number(c.rate_percentage || c.rate || 10), 0) / totalCount).toFixed(1)
      : '10.0';

    return [
      {
        label: "Active Commission Rules",
        value: totalCount.toLocaleString(),
        subtext: "Platform standard & category tiers",
        icon: Percent,
        color: "text-[var(--color-info-text)] dark:text-[var(--color-info-dark-text)]",
        bg: "bg-[var(--color-info-bg)] dark:bg-[var(--color-info-dark-bg)]"
      },
      {
        label: "Platform Standard Rate",
        value: `${defaultRate}%`,
        subtext: "Global baseline deduction",
        icon: ShieldCheck,
        color: "text-[var(--color-success-text)] dark:text-[var(--color-success-dark-text)]",
        bg: "bg-[var(--color-success-bg)] dark:bg-[var(--color-success-dark-bg)]"
      },
      {
        label: "Category Specific Tiers",
        value: categoryCount.toLocaleString(),
        subtext: "Hotels, tours, dining overrides",
        icon: Layers,
        color: "text-[var(--color-warning-text)] dark:text-[var(--color-warning-dark-text)]",
        bg: "bg-[var(--color-warning-bg)] dark:bg-[var(--color-warning-dark-bg)]"
      },
      {
        label: "Average System Fee",
        value: `${avgRate}%`,
        subtext: "Effective platform-wide deduction",
        icon: TrendingUp,
        color: "text-[var(--color-purple-badge-text)] dark:text-[var(--color-purple-badge-dark-text)]",
        bg: "bg-[var(--color-purple-badge-bg)] dark:bg-[var(--color-purple-badge-dark-bg)]"
      }
    ];
  }, [commissions]);

  const handleOpenAdd = () => {
    setEditingRule(null);
    setCategoryName('');
    setRatePercent('10.0');
    setDescription('');
    setIsModalOpen(true);
  };

  const handleOpenEdit = (rule) => {
    setEditingRule(rule);
    setCategoryName(rule.category?.name || rule.rule_name || rule.name || '');
    setRatePercent(String(rule.rate_percentage || rule.rate || '10.0'));
    setDescription(rule.description || '');
    setIsModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const rate = parseFloat(ratePercent);
    if (isNaN(rate) || rate < 0 || rate > 100) {
      showError('Please enter a valid commission rate percentage (0 - 100%).');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        name: categoryName.trim() || 'Custom Commission Tier',
        rate_percentage: rate,
        rule_name: categoryName.trim() || undefined,
        description: description.trim() || undefined,
        scope: editingRule?.scope || (categoryName.trim() ? 'category' : 'platform_default'),
      };

      if (editingRule) {
        const res = await commissionService.updateCommission(editingRule.id, payload);
        if (res?.success) {
          showSuccess('Commission rate updated successfully.');
          setIsModalOpen(false);
          fetchCommissions(true);
        } else {
          showError(res?.message || 'Failed to update commission rate.');
        }
      } else {
        const res = await commissionService.createCommission(payload);
        if (res?.success) {
          showSuccess('New commission rule established.');
          setIsModalOpen(false);
          fetchCommissions(true);
        } else {
          showError(res?.message || 'Failed to create commission rule.');
        }
      }
    } catch (err) {
      showError(err?.message || 'Unable to save commission settings.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col">
      {/* Header Section */}
      <div className="mb-6 md:mb-8">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] tracking-tight">
              Commission & Platform Revenue Engine
            </h1>
            <p className="text-xs sm:text-sm text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mt-1">
              Configure system-wide commission percentages, category tiers (Hotels, Tours, Dining, Transport), and fee deductions.
            </p>
          </div>
          <div className="flex items-center gap-2.5 shrink-0 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => fetchCommissions(true)}
              disabled={isRefreshing}
              className="flex items-center justify-center gap-1.5 md:gap-2 px-3.5 py-2 text-xs md:text-sm font-medium rounded-md border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] hover:bg-[var(--color-surface-hover-light)] dark:hover:bg-[var(--color-surface-hover-dark)] text-[#003E83] dark:text-blue-400 transition-colors cursor-pointer w-full sm:w-auto shadow-xs"
            >
              <RefreshCw className={`w-4 h-4 shrink-0 ${isRefreshing ? 'animate-spin text-blue-600' : ''}`} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={handleOpenAdd}
              className="flex items-center justify-center gap-1.5 md:gap-2 px-4 py-2 text-xs md:text-sm font-medium rounded-md bg-[#003E83] hover:bg-[#002e62] text-white transition-colors shrink-0 w-full sm:w-auto cursor-pointer shadow-xs"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>Add Commission Rate</span>
            </button>
          </div>
        </div>
      </div>

      {/* Stats Cards Section */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6 sm:mb-8">
        {statsList.map((stat, index) => {
          const IconComponent = stat.icon;
          return (
            <div
              key={index}
              className="bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] rounded-md p-4 shadow-xs border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] flex flex-col justify-between"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] font-medium truncate">
                    {stat.label}
                  </p>
                  <p className="text-lg md:text-xl font-bold text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] mt-1 tracking-tight">
                    {stat.value}
                  </p>
                </div>
                <div className={`p-2 rounded-md shrink-0 ${stat.bg}`}>
                  <IconComponent className={`w-4 h-4 md:w-5 md:h-5 ${stat.color}`} />
                </div>
              </div>
              <p className="text-[11px] text-[var(--color-text-muted-light)] dark:text-[var(--color-text-secondary-dark)] mt-2">
                {stat.subtext}
              </p>
            </div>
          );
        })}
      </div>

      {/* Main Table Container */}
      <div className="bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] rounded-md shadow-sm border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] overflow-hidden flex-1">
        {/* Toolbar Header */}
        <div className="px-4 md:px-6 py-4 border-b border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)]">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <h2 className="text-lg md:text-xl font-bold text-[var(--color-text-primary-light)] dark:text-[var(--color-white)]">
                Commission Rules & Category Tiers
              </h2>
              {commissions.length !== undefined && (
                <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-blue-50 text-[#003E83] dark:bg-blue-950/50 dark:text-blue-400 border border-blue-100 dark:border-blue-900/40">
                  {commissions.length} {commissions.length === 1 ? 'rule' : 'rules'}
                </span>
              )}
            </div>

            <div className="flex items-center gap-3 self-start sm:self-auto">
              <div className="text-xs text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] flex items-center gap-1.5 bg-blue-50/60 dark:bg-blue-950/20 px-3 py-1.5 rounded-md border border-blue-100 dark:border-blue-900/40">
                <ShieldCheck className="w-4 h-4 text-[#003E83] dark:text-blue-400 shrink-0" />
                <span>Auto-deducted at payment confirmation</span>
              </div>
            </div>
          </div>
        </div>

        {/* Table View */}
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-[var(--color-border-light)] dark:divide-[var(--color-border-dark)]">
            <thead className="bg-[var(--color-surface-hover-light)]/50 dark:bg-[var(--color-surface-hover-dark)]/50">
              <tr>
                <th className="pl-4 pr-2 py-3.5 text-xs font-medium text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] uppercase tracking-wider w-10 text-center">
                  #
                </th>
                <th className="px-4 py-3.5 text-left text-xs font-medium text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] uppercase tracking-wider whitespace-nowrap">
                  RULE / SCOPE
                </th>
                <th className="px-4 py-3.5 text-left text-xs font-medium text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] uppercase tracking-wider whitespace-nowrap">
                  CATEGORY TIER
                </th>
                <th className="px-4 py-3.5 text-right text-xs font-medium text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] uppercase tracking-wider whitespace-nowrap">
                  COMMISSION RATE
                </th>
                <th className="px-4 py-3.5 text-left text-xs font-medium text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] uppercase tracking-wider whitespace-nowrap">
                  DESCRIPTION
                </th>
                <th className="px-4 py-3.5 text-center text-xs font-medium text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] uppercase tracking-wider whitespace-nowrap">
                  STATUS
                </th>
                <th className="px-4 py-3.5 text-right text-xs font-medium text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] uppercase tracking-wider whitespace-nowrap">
                  ACTION
                </th>
              </tr>
            </thead>
            <tbody className="bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] divide-y divide-[var(--color-border-light)] dark:divide-[var(--color-border-dark)]">
              {loading ? (
                <tr>
                  <td colSpan={7} className="text-center py-12 text-[var(--color-text-muted-light)]">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-[#003E83]" />
                    <span>Loading commission configuration...</span>
                  </td>
                </tr>
              ) : commissions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-12 px-4">
                    <Percent className="w-12 h-12 text-[#003E83] mx-auto mb-2 opacity-80" />
                    <h3 className="text-base font-semibold text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] mb-1">
                      No commission rules found
                    </h3>
                    <p className="text-xs text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mb-3">
                      Click below to configure standard platform commission rates.
                    </p>
                    <button
                      type="button"
                      onClick={handleOpenAdd}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs md:text-sm font-medium rounded-md bg-[#003E83] hover:bg-[#002e62] text-white transition-colors cursor-pointer shadow-xs"
                    >
                      <Plus className="w-4 h-4 shrink-0" />
                      <span>Add Commission Rule</span>
                    </button>
                  </td>
                </tr>
              ) : (
                commissions.map((c, index) => {
                  return (
                    <tr key={c.id} className="hover:bg-[var(--color-surface-hover-light)] dark:hover:bg-[var(--color-surface-hover-dark)]/50 transition-colors">
                      <td className="pl-4 pr-2 py-3.5 whitespace-nowrap text-xs font-medium text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] font-mono text-center">
                        {index + 1}
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="font-semibold text-xs md:text-sm text-[var(--color-text-primary-light)] dark:text-[var(--color-white)]">
                          {c.name || c.rule_name || (c.category_id ? `${c.category?.name || 'Category'} Tier` : 'Platform Global Standard')}
                        </div>
                        <div className="text-[11px] text-[var(--color-text-muted-light)] dark:text-[var(--color-text-secondary-dark)] font-mono">
                          Scope: {c.scope || 'platform_default'}
                        </div>
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--color-text-primary-light)] dark:text-[var(--color-white)]">
                          <Building2 className="w-3.5 h-3.5 text-[#003E83] dark:text-blue-400" />
                          <span>{c.category?.name || 'All Categories'}</span>
                        </span>
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap text-right">
                        <span className="text-sm font-black text-[var(--color-text-primary-light)] dark:text-[var(--color-white)]">
                          {Number(c.rate_percentage || c.rate || 10).toFixed(1)}%
                        </span>
                      </td>

                      <td className="px-4 py-3.5">
                        <span className="text-xs text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] max-w-xs truncate block">
                          {c.description || 'Automated platform fee applied on checkout.'}
                        </span>
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap text-center">
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/50">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Active</span>
                        </span>
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap text-right text-xs">
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(c)}
                          className="p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-zinc-800 text-[var(--color-text-secondary-light)] hover:text-[#003E83] dark:hover:text-blue-400 transition-colors cursor-pointer"
                          title="Edit Commission Rate"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-alert-backdrop">
          <div className="w-full max-w-md rounded-md bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] shadow-2xl p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] pb-3">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-md bg-[var(--color-info-bg)] text-[#003E83] dark:text-blue-400">
                  <Percent className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[var(--color-text-primary-light)] dark:text-[var(--color-white)]">
                    {editingRule ? 'Edit Commission Rate' : 'Add Commission Rate'}
                  </h3>
                  <p className="text-[11px] text-[var(--color-text-muted-light)] dark:text-[var(--color-text-secondary-dark)]">
                    Define platform service fee for bookings
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1 rounded-md text-[var(--color-text-muted-light)] hover:text-[var(--color-text-primary-light)] dark:hover:text-white transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mb-1">
                  Rule Name or Category <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={categoryName}
                  onChange={(e) => setCategoryName(e.target.value)}
                  placeholder="e.g. Hotel & Resorts, Boutique Cafes, Eco Tours"
                  className="w-full px-3.5 py-2 text-xs md:text-sm rounded-md border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] focus:outline-none focus:ring-2 focus:ring-[var(--color-input)] focus:border-transparent"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mb-1">
                  Commission Percentage (%) <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="100"
                    required
                    value={ratePercent}
                    onChange={(e) => setRatePercent(e.target.value)}
                    placeholder="10.0"
                    className="w-full pl-3.5 pr-8 py-2 text-xs md:text-sm rounded-md border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] focus:outline-none focus:ring-2 focus:ring-[var(--color-input)] focus:border-transparent font-mono"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 font-bold text-[var(--color-text-muted-light)] dark:text-[var(--color-text-secondary-dark)]">
                    %
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mb-1">
                  Description / Operational Notes
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Applies to all confirmed guest checkout bookings under this category."
                  className="w-full px-3.5 py-2 text-xs md:text-sm rounded-md border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] focus:outline-none focus:ring-2 focus:ring-[var(--color-input)] focus:border-transparent"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)]">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs md:text-sm font-medium rounded-md border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] hover:bg-[var(--color-surface-hover-light)] dark:hover:bg-[var(--color-surface-hover-dark)] transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 text-xs md:text-sm font-medium rounded-md bg-[#003E83] hover:bg-[#002e62] text-white transition-colors cursor-pointer shadow-xs disabled:opacity-50"
                >
                  {isSubmitting ? 'Saving...' : editingRule ? 'Update Rule' : 'Save Rule'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
