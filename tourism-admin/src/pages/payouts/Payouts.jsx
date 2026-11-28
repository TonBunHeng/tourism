import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  DollarSign,
  ArrowUpRight,
  Clock,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Search,
  Building2,
  Copy,
  Check,
  X,
  AlertTriangle,
  FileText,
  ChevronDown,
  TrendingUp,
  Wallet
} from 'lucide-react';
import payoutService from '../../services/payoutService';
import SimplePagination from '../../components/common/SimplePagination';
import { useAlert } from '../../context/AlertContext';
import useRealtimeSync from '../../hooks/useRealtimeSync';

export default function Payouts() {
  const { showSuccess, showError } = useAlert();

  const [payouts, setPayouts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [currentPage, setCurrentPage] = useState(1);
  const [copiedCode, setCopiedCode] = useState(null);
  const itemsPerPage = 10;

  // Approve Modal
  const [approvingPayout, setApprovingPayout] = useState(null);
  const [settlementRef, setSettlementRef] = useState('');
  const [isSubmittingApprove, setIsSubmittingApprove] = useState(false);

  // Reject Modal
  const [rejectingPayout, setRejectingPayout] = useState(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [isSubmittingReject, setIsSubmittingReject] = useState(false);

  const fetchPayouts = useCallback(async (isManual = false, isSilent = false) => {
    if (isManual) setIsRefreshing(true);
    else if (!isSilent) setLoading(true);

    try {
      const res = await payoutService.getPayouts();
      const list = res?.data?.payouts || res?.data || [];
      setPayouts(Array.isArray(list) ? list : []);
    } catch (err) {
      console.error('Failed to load payouts:', err);
      showError('Failed to retrieve business payouts.');
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  }, [showError]);

  useEffect(() => {
    fetchPayouts();
  }, [fetchPayouts]);

  useRealtimeSync(
    () => fetchPayouts(false, true),
    15000,
    ['payout_updated', 'booking_updated', 'payment_updated']
  );

  const handleCopyCode = (code) => {
    if (!code) return;
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const filteredPayouts = useMemo(() => {
    return payouts.filter((p) => {
      const ref = (p.payout_reference || '').toLowerCase();
      const bName = (p.business?.name || '').toLowerCase();
      const accName = (p.bank_account_name || p.account_name || '').toLowerCase();
      const term = searchTerm.toLowerCase().trim();

      const matchesSearch = !term || ref.includes(term) || bName.includes(term) || accName.includes(term);
      const matchesStatus = statusFilter === 'all' || (p.status || '').toLowerCase() === statusFilter.toLowerCase();

      return matchesSearch && matchesStatus;
    });
  }, [payouts, searchTerm, statusFilter]);

  const totalRecords = filteredPayouts.length;
  const totalPages = Math.ceil(totalRecords / itemsPerPage) || 1;
  const startIndex = (currentPage - 1) * itemsPerPage;
  const paginatedPayouts = filteredPayouts.slice(startIndex, startIndex + itemsPerPage);

  // Stats calculation
  const statsList = useMemo(() => {
    const totalCount = payouts.length;
    const pendingCount = payouts.filter((p) => p.status === 'pending').length;
    const approvedCount = payouts.filter((p) => p.status === 'approved' || p.status === 'completed').length;
    const totalVolume = payouts
      .filter((p) => p.status === 'approved' || p.status === 'completed')
      .reduce((sum, p) => sum + Number(p.amount || 0), 0);

    return [
      {
        label: "Total Settlement Requests",
        value: totalCount.toLocaleString(),
        subtext: "All-time merchant withdrawals",
        icon: Wallet,
        color: "text-[var(--color-info-text)] dark:text-[var(--color-info-dark-text)]",
        bg: "bg-[var(--color-info-bg)] dark:bg-[var(--color-info-dark-bg)]"
      },
      {
        label: "Pending Review",
        value: pendingCount.toLocaleString(),
        subtext: "Awaiting admin authorization",
        icon: Clock,
        color: "text-[var(--color-warning-text)] dark:text-[var(--color-warning-dark-text)]",
        bg: "bg-[var(--color-warning-bg)] dark:bg-[var(--color-warning-dark-bg)]"
      },
      {
        label: "Approved & Completed",
        value: approvedCount.toLocaleString(),
        subtext: "Successfully disbursed",
        icon: CheckCircle2,
        color: "text-[var(--color-success-text)] dark:text-[var(--color-success-dark-text)]",
        bg: "bg-[var(--color-success-bg)] dark:bg-[var(--color-success-dark-bg)]"
      },
      {
        label: "Disbursed Volume",
        value: `$${totalVolume.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        subtext: "Net earnings remitted",
        icon: DollarSign,
        color: "text-[var(--color-purple-badge-text)] dark:text-[var(--color-purple-badge-dark-text)]",
        bg: "bg-[var(--color-purple-badge-bg)] dark:bg-[var(--color-purple-badge-dark-bg)]"
      }
    ];
  }, [payouts]);

  const handleOpenApprove = (p) => {
    setApprovingPayout(p);
    setSettlementRef(`SETTLE-${Date.now().toString().slice(-6)}`);
  };

  const handleConfirmApprove = async (e) => {
    e.preventDefault();
    setIsSubmittingApprove(true);
    try {
      const res = await payoutService.approvePayout(approvingPayout.id, {
        settlement_reference: settlementRef.trim() || undefined,
      });
      if (res?.success) {
        showSuccess('Payout approved and settled to business account.');
        setApprovingPayout(null);
        fetchPayouts(true);
      } else {
        showError(res?.message || 'Failed to approve payout.');
      }
    } catch (err) {
      showError(err?.message || 'Unable to approve payout.');
    } finally {
      setIsSubmittingApprove(false);
    }
  };

  const handleOpenReject = (p) => {
    setRejectingPayout(p);
    setRejectionReason('');
  };

  const handleConfirmReject = async (e) => {
    e.preventDefault();
    if (!rejectionReason.trim()) {
      showError('Please state a reason for rejecting the payout request.');
      return;
    }

    setIsSubmittingReject(true);
    try {
      const res = await payoutService.rejectPayout(rejectingPayout.id, {
        rejection_reason: rejectionReason.trim(),
      });
      if (res?.success) {
        showSuccess('Payout settlement declined. Funds reverted to merchant balance.');
        setRejectingPayout(null);
        fetchPayouts(true);
      } else {
        showError(res?.message || 'Failed to reject payout.');
      }
    } catch (err) {
      showError(err?.message || 'Unable to decline payout.');
    } finally {
      setIsSubmittingReject(false);
    }
  };

  const getStatusBadge = (status) => {
    switch ((status || '').toLowerCase()) {
      case 'completed':
      case 'approved':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/50">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Approved</span>
          </span>
        );
      case 'rejected':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-semibold bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-800/50">
            <XCircle className="w-3.5 h-3.5" />
            <span>Rejected</span>
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-semibold bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800/50">
            <Clock className="w-3.5 h-3.5" />
            <span>Pending Review</span>
          </span>
        );
    }
  };

  return (
    <div className="flex flex-col">
      {/* Header Section */}
      <div className="mb-6 md:mb-8">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] tracking-tight">
              Business Payout Settlements
            </h1>
            <p className="text-xs sm:text-sm text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mt-1">
              Review, verify, and settle net booking earnings requested by Cambodian tourism business partners.
            </p>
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
                All Payout Requests
              </h2>
              {totalRecords !== undefined && (
                <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-blue-50 text-[#003E83] dark:bg-blue-950/50 dark:text-blue-400 border border-blue-100 dark:border-blue-900/40">
                  {totalRecords} {totalRecords === 1 ? 'request' : 'requests'}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3 self-start sm:self-auto">
              {/* Search Bar */}
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-[var(--color-text-muted-light)] dark:text-[var(--color-text-secondary-dark)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => {
                    setSearchTerm(e.target.value);
                    setCurrentPage(1);
                  }}
                  placeholder="Search ref, merchant, or account..."
                  className="w-full pl-9 pr-3 py-1.5 md:py-2 text-xs md:text-sm rounded-md border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] focus:outline-none focus:ring-2 focus:ring-[var(--color-input)] focus:border-transparent"
                />
              </div>

              {/* Status Filter */}
              <div className="relative">
                <select
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="appearance-none w-full sm:w-auto pl-3 pr-8 py-1.5 md:py-2 border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-input)] focus:border-transparent bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] text-xs md:text-sm cursor-pointer shadow-xs font-medium"
                >
                  <option value="all">All Statuses</option>
                  <option value="pending">Pending Review</option>
                  <option value="approved">Approved</option>
                  <option value="rejected">Rejected</option>
                </select>
                <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--color-text-muted-light)] dark:text-[var(--color-text-secondary-dark)] pointer-events-none" />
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
                  PAYOUT REF
                </th>
                <th className="px-4 py-3.5 text-left text-xs font-medium text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] uppercase tracking-wider whitespace-nowrap">
                  MERCHANT PARTNER
                </th>
                <th className="px-4 py-3.5 text-left text-xs font-medium text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] uppercase tracking-wider whitespace-nowrap">
                  METHOD
                </th>
                <th className="px-4 py-3.5 text-left text-xs font-medium text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] uppercase tracking-wider whitespace-nowrap">
                  BANK ACCOUNT
                </th>
                <th className="px-4 py-3.5 text-right text-xs font-medium text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] uppercase tracking-wider whitespace-nowrap">
                  SETTLEMENT AMOUNT
                </th>
                <th className="px-4 py-3.5 text-center text-xs font-medium text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] uppercase tracking-wider whitespace-nowrap">
                  STATUS
                </th>
                <th className="px-4 py-3.5 text-left text-xs font-medium text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] uppercase tracking-wider whitespace-nowrap">
                  REQUESTED AT
                </th>
                <th className="px-4 py-3.5 text-right text-xs font-medium text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] uppercase tracking-wider whitespace-nowrap">
                  ACTIONS
                </th>
              </tr>
            </thead>
            <tbody className="bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] divide-y divide-[var(--color-border-light)] dark:divide-[var(--color-border-dark)]">
              {loading ? (
                <tr>
                  <td colSpan={9} className="text-center py-12 text-[var(--color-text-muted-light)]">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-[#003E83]" />
                    <span>Loading payout requests...</span>
                  </td>
                </tr>
              ) : paginatedPayouts.length === 0 ? (
                <tr>
                  <td colSpan={9} className="text-center py-12 px-4">
                    <ArrowUpRight className="w-12 h-12 text-[#003E83] mx-auto mb-2 opacity-80" />
                    <h3 className="text-base font-semibold text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] mb-1">
                      No payouts found
                    </h3>
                    <p className="text-xs text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)]">
                      No business settlement requests match your current filters.
                    </p>
                  </td>
                </tr>
              ) : (
                paginatedPayouts.map((p, index) => {
                  const isPending = (p.status || '').toLowerCase() === 'pending';

                  return (
                    <tr key={p.id} className="hover:bg-[var(--color-surface-hover-light)] dark:hover:bg-[var(--color-surface-hover-dark)]/50 transition-colors">
                      <td className="pl-4 pr-2 py-3.5 whitespace-nowrap text-xs font-medium text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] font-mono text-center">
                        {startIndex + index + 1}
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleCopyCode(p.payout_reference)}
                          className="inline-flex items-center gap-1.5 font-mono text-xs font-bold bg-blue-50 dark:bg-blue-950/60 text-[#003E83] dark:text-blue-400 border border-blue-100 dark:border-blue-900/40 px-2 py-1 rounded-md hover:bg-blue-100 transition-colors cursor-pointer"
                          title="Click to copy payout reference"
                        >
                          <span>{p.payout_reference || `PO-${p.id}`}</span>
                          {copiedCode === p.payout_reference ? (
                            <Check className="w-3 h-3 text-emerald-500" />
                          ) : (
                            <Copy className="w-3 h-3 text-slate-400" />
                          )}
                        </button>
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="text-xs font-semibold text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] truncate max-w-xs">
                          {p.business?.name || `Business #${p.business_id}`}
                        </div>
                        <div className="text-[11px] text-[var(--color-text-muted-light)] dark:text-[var(--color-text-secondary-dark)]">
                          Owner: {p.business?.owner?.name || p.requester?.name || 'Partner Account'}
                        </div>
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span className="capitalize text-xs font-medium text-[var(--color-text-primary-light)] dark:text-[var(--color-white)]">
                          {p.payout_method?.replace(/_/g, ' ') || 'Bank Transfer'}
                        </span>
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="text-xs font-semibold text-[var(--color-text-primary-light)] dark:text-[var(--color-white)]">
                          {p.bank_account_name || p.account_name || 'N/A'}
                        </div>
                        <div className="text-[11px] font-mono text-[var(--color-text-muted-light)] dark:text-[var(--color-text-secondary-dark)]">
                          {p.bank_account_number || p.account_number || p.bank_name}
                        </div>
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap text-right">
                        <div className="text-xs font-black text-emerald-600 dark:text-emerald-400">
                          ${Number(p.amount || 0).toFixed(2)}
                        </div>
                        <div className="text-[10px] text-[var(--color-text-muted-light)] dark:text-[var(--color-text-secondary-dark)] uppercase">
                          {p.currency || 'USD'}
                        </div>
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap text-center">
                        {getStatusBadge(p.status)}
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="text-xs text-[var(--color-text-primary-light)] dark:text-[var(--color-white)]">
                          {p.created_at ? new Date(p.created_at).toLocaleDateString() : 'N/A'}
                        </div>
                        <div className="text-[10px] text-[var(--color-text-muted-light)] dark:text-[var(--color-text-secondary-dark)]">
                          {p.created_at ? new Date(p.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                        </div>
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap text-right text-xs">
                        {isPending ? (
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenApprove(p)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-md border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition-colors cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Approve</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenReject(p)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-md border border-rose-200 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/50 transition-colors cursor-pointer"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>Decline</span>
                            </button>
                          </div>
                        ) : (
                          <span className="font-mono text-[11px] text-[var(--color-text-muted-light)] dark:text-[var(--color-text-secondary-dark)]">
                            {p.settlement_reference || (p.status === 'rejected' ? 'Declined' : 'Settled')}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="p-3 sm:p-4 border-t border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)]">
          <SimplePagination
            currentPage={currentPage}
            totalPages={totalPages}
            onPageChange={(page) => setCurrentPage(page)}
          />
        </div>
      </div>

      {/* Approve Modal */}
      {approvingPayout && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-alert-backdrop"
          onClick={() => setApprovingPayout(null)}
        >
          <div
            className="bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] rounded-md max-w-lg w-full shadow-2xl border border-[var(--color-border-subtle-light)] dark:border-[var(--color-modal-border)] overflow-hidden animate-alert-popup flex flex-col max-h-[90vh] text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-[var(--color-border-subtle-light)] dark:border-[var(--color-modal-border)] bg-[var(--color-surface-hover-light)]/50 dark:bg-[var(--color-surface-hover-dark)]/30 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-md bg-emerald-500/10 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                  <CheckCircle2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[var(--color-text-primary-light)] dark:text-[var(--color-white)]">
                    Approve Settlement
                  </h3>
                  <p className="text-xs text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mt-0.5">
                    {approvingPayout.payout_reference}
                  </p>
                </div>
              </div>
            </div>

            <form onSubmit={handleConfirmApprove} className="flex flex-col flex-1 min-h-0 overflow-hidden">
              <div className="p-6 space-y-4 overflow-y-auto flex-1">
                <div className="p-4 rounded-md bg-[var(--color-surface-hover-light)]/60 dark:bg-zinc-800/40 border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] space-y-2">
                  <div className="flex justify-between items-center">
                    <span className="text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)]">Merchant Partner:</span>
                    <span className="font-semibold text-[var(--color-text-primary-light)] dark:text-[var(--color-white)]">{approvingPayout.business?.name}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)]">Account Details:</span>
                    <span className="font-mono">{approvingPayout.bank_account_number || approvingPayout.bank_name}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)]">Net Payout Amount:</span>
                    <span className="font-black text-emerald-600 dark:text-emerald-400 text-sm">${Number(approvingPayout.amount).toFixed(2)} USD</span>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mb-1.5">
                    Settlement Transaction Trace Ref <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={settlementRef}
                    onChange={(e) => setSettlementRef(e.target.value)}
                    placeholder="e.g. ABA-TXN-882319"
                    className="w-full px-3.5 py-2.5 text-sm rounded-md border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)]/70 bg-[var(--color-bg-light)] dark:bg-[var(--color-input-dark-bg)] text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] placeholder-[var(--color-text-muted-light)] focus:outline-none focus:ring-2 focus:ring-[var(--color-input)] transition-all font-mono"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2.5 px-6 py-4 border-t border-[var(--color-border-subtle-light)] dark:border-[var(--color-modal-border)] bg-[var(--color-surface-hover-light)]/40 dark:bg-[var(--color-surface-hover-dark)]/20 shrink-0">
                <button
                  type="button"
                  onClick={() => setApprovingPayout(null)}
                  className="flex-1 py-2.5 px-4 text-sm font-medium rounded-md border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] hover:bg-[var(--color-surface-hover-light)] dark:hover:bg-[var(--color-surface-hover-dark)] transition-colors text-center cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingApprove}
                  className="flex-1 py-2.5 px-4 text-sm font-medium rounded-md bg-[#15803d] hover:bg-[#166534] text-white transition-all cursor-pointer shadow-xs disabled:opacity-50"
                >
                  {isSubmittingApprove ? 'Authorizing...' : 'Authorize Disbursement'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reject Modal */}
      {rejectingPayout && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-alert-backdrop"
          onClick={() => setRejectingPayout(null)}
        >
          <div
            className="bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] rounded-md max-w-lg w-full shadow-2xl border border-[var(--color-border-subtle-light)] dark:border-[var(--color-modal-border)] overflow-hidden animate-alert-popup flex flex-col max-h-[90vh] text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-[var(--color-border-subtle-light)] dark:border-[var(--color-modal-border)] bg-[var(--color-surface-hover-light)]/50 dark:bg-[var(--color-surface-hover-dark)]/30 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-md bg-rose-500/10 flex items-center justify-center text-rose-600 dark:text-rose-400 shrink-0">
                  <AlertTriangle className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[var(--color-text-primary-light)] dark:text-[var(--color-white)]">
                    Decline Payout Request
                  </h3>
                  <p className="text-xs text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mt-0.5">
                    {rejectingPayout.payout_reference}
                  </p>
                </div>
              </div>
            </div>

            <form onSubmit={handleConfirmReject} className="flex flex-col flex-1 min-h-0 overflow-hidden">
              <div className="p-6 space-y-4 overflow-y-auto flex-1">
                <p className="text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] text-xs leading-relaxed">
                  Declining this request will cancel disbursement and release the amount back into the merchant’s available balance.
                </p>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mb-1.5">
                    Reason for Rejection <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={rejectionReason}
                    onChange={(e) => setRejectionReason(e.target.value)}
                    placeholder="Specify bank mismatch, invalid credentials, or compliance reason..."
                    className="w-full px-3.5 py-2.5 text-sm rounded-md border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)]/70 bg-[var(--color-bg-light)] dark:bg-[var(--color-input-dark-bg)] text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] placeholder-[var(--color-text-muted-light)] focus:outline-none focus:ring-2 focus:ring-[var(--color-input)] resize-none transition-all"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2.5 px-6 py-4 border-t border-[var(--color-border-subtle-light)] dark:border-[var(--color-modal-border)] bg-[var(--color-surface-hover-light)]/40 dark:bg-[var(--color-surface-hover-dark)]/20 shrink-0">
                <button
                  type="button"
                  onClick={() => setRejectingPayout(null)}
                  className="flex-1 py-2.5 px-4 text-sm font-medium rounded-md border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] hover:bg-[var(--color-surface-hover-light)] dark:hover:bg-[var(--color-surface-hover-dark)] transition-colors text-center cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingReject}
                  className="flex-1 py-2.5 px-4 text-sm font-medium rounded-md bg-[#b91c1c] hover:bg-[#991b1b] text-white transition-all cursor-pointer shadow-xs disabled:opacity-50"
                >
                  {isSubmittingReject ? 'Rejecting...' : 'Confirm Decline'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
