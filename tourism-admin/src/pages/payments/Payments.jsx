import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  CreditCard,
  DollarSign,
  TrendingUp,
  Percent,
  RefreshCw,
  Search,
  CheckCircle2,
  Clock,
  AlertTriangle,
  X,
  Eye,
  Building2,
  Copy,
  Check,
  ChevronDown,
  QrCode,
  ShieldCheck,
  Calendar
} from 'lucide-react';
import paymentService from '../../services/paymentService';
import SimplePagination from '../../components/common/SimplePagination';
import { useAlert } from '../../context/AlertContext';
import { useSearch } from '../../context/SearchContext';

export default function Payments() {
  const { showError } = useAlert();
  const { searchTerm: globalSearch } = useSearch();

  const [payments, setPayments] = useState([]);
  const [financialOverview, setFinancialOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Filters
  const [localSearch, setLocalSearch] = useState('');
  const [methodFilter, setMethodFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [currentPage, setCurrentPage] = useState(1);
  const [copiedCode, setCopiedCode] = useState(null);
  const itemsPerPage = 10;

  // Selected for Details
  const [selectedPayment, setSelectedPayment] = useState(null);

  const activeSearch = globalSearch || localSearch;

  const fetchPayments = useCallback(async (isManual = false) => {
    if (isManual) setIsRefreshing(true);
    else setLoading(true);

    try {
      const [payRes, finRes] = await Promise.allSettled([
        paymentService.getPayments(),
        paymentService.getFinancialOverview(),
      ]);

      if (payRes.status === 'fulfilled') {
        const list = payRes.value?.data?.payments || payRes.value?.data || [];
        setPayments(Array.isArray(list) ? list : []);
      }
      if (finRes.status === 'fulfilled') {
        setFinancialOverview(finRes.value?.data || null);
      }
    } catch (err) {
      console.error('Failed to load payments:', err);
      showError('Failed to retrieve payments ledger.');
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  }, [showError]);

  useEffect(() => {
    fetchPayments();
  }, [fetchPayments]);

  const handleCopyCode = (code) => {
    if (!code) return;
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const filteredPayments = useMemo(() => {
    return payments.filter((p) => {
      const ref = (p.payment_reference || '').toLowerCase();
      const bRef = (p.booking?.booking_reference || '').toLowerCase();
      const cName = (p.customer_name || p.booking?.customer_name || '').toLowerCase();
      const bName = (p.business?.name || '').toLowerCase();
      const term = activeSearch.toLowerCase().trim();

      const matchesSearch = !term || ref.includes(term) || bRef.includes(term) || cName.includes(term) || bName.includes(term);
      const matchesMethod = methodFilter === 'all' || (p.payment_method || '').toLowerCase() === methodFilter.toLowerCase();
      const matchesStatus = statusFilter === 'all' || (p.status || '').toLowerCase() === statusFilter.toLowerCase();

      return matchesSearch && matchesMethod && matchesStatus;
    });
  }, [payments, activeSearch, methodFilter, statusFilter]);

  const totalRecords = filteredPayments.length;
  const totalPages = Math.ceil(totalRecords / itemsPerPage) || 1;
  const startIndex = (currentPage - 1) * itemsPerPage;
  const paginatedPayments = filteredPayments.slice(startIndex, startIndex + itemsPerPage);

  // Statistics calculation
  const statsList = useMemo(() => {
    const grossVal = financialOverview?.gross_volume || payments.reduce((sum, p) => p.status === 'paid' ? sum + Number(p.amount || 0) : sum, 0);
    const commVal = financialOverview?.total_commission || payments.reduce((sum, p) => p.status === 'paid' ? sum + Number(p.commission_fee || (p.amount * 0.1)) : sum, 0);
    const pendingVal = financialOverview?.pending_payouts || payments.filter((p) => p.status === 'pending').reduce((sum, p) => sum + Number(p.amount || 0), 0);
    const settledVal = financialOverview?.completed_payouts || payments.filter((p) => p.status === 'paid').length;

    return [
      {
        label: "Gross Transaction Volume",
        value: `$${Number(grossVal).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        subtext: "Total processed payments",
        icon: DollarSign,
        color: "text-[var(--color-success-text)] dark:text-[var(--color-success-dark-text)]",
        bg: "bg-[var(--color-success-bg)] dark:bg-[var(--color-success-dark-bg)]"
      },
      {
        label: "Platform Revenue",
        value: `$${Number(commVal).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        subtext: "Retained platform fee",
        icon: Percent,
        color: "text-[var(--color-info-text)] dark:text-[var(--color-info-dark-text)]",
        bg: "bg-[var(--color-info-bg)] dark:bg-[var(--color-info-dark-bg)]"
      },
      {
        label: "Pending Verification",
        value: `$${Number(pendingVal).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        subtext: "Awaiting bank gateway",
        icon: Clock,
        color: "text-[var(--color-warning-text)] dark:text-[var(--color-warning-dark-text)]",
        bg: "bg-[var(--color-warning-bg)] dark:bg-[var(--color-warning-dark-bg)]"
      },
      {
        label: "Settled Payments",
        value: (settledVal || 0).toLocaleString(),
        subtext: "Successful transactions",
        icon: TrendingUp,
        color: "text-[var(--color-purple-badge-text)] dark:text-[var(--color-purple-badge-dark-text)]",
        bg: "bg-[var(--color-purple-badge-bg)] dark:bg-[var(--color-purple-badge-dark-bg)]"
      }
    ];
  }, [financialOverview, payments]);

  const getMethodBadge = (method) => {
    const m = (method || '').toLowerCase();
    if (m === 'khqr' || m === 'bakong') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-900/40">
          <QrCode className="w-3 h-3" />
          <span>KHQR / Bakong</span>
        </span>
      );
    }
    if (m === 'aba' || m === 'aba_payway') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold bg-blue-50 dark:bg-blue-950/40 text-[#003E83] dark:text-blue-400 border border-blue-200 dark:border-blue-900/40">
          <Building2 className="w-3 h-3" />
          <span>ABA PayWay</span>
        </span>
      );
    }
    if (m === 'card' || m === 'credit_card') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-400 border border-purple-200 dark:border-purple-900/40">
          <CreditCard className="w-3 h-3" />
          <span>Card</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 border border-slate-200 dark:border-zinc-700">
        <DollarSign className="w-3 h-3" />
        <span className="capitalize">{method || 'Standard'}</span>
      </span>
    );
  };

  const getStatusBadge = (status) => {
    switch ((status || '').toLowerCase()) {
      case 'paid':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/50">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Paid</span>
          </span>
        );
      case 'failed':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-semibold bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-800/50">
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>Failed</span>
          </span>
        );
      case 'refunded':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-semibold bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-400 border border-purple-200 dark:border-purple-800/50">
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refunded</span>
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-semibold bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800/50">
            <Clock className="w-3.5 h-3.5" />
            <span>{status || 'Pending'}</span>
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
              Payments & Transactions
            </h1>
            <p className="text-xs sm:text-sm text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] mt-1">
              Real-time ledger of tourist payments, merchant commissions, and transaction gateways (KHQR, ABA, Cards).
            </p>
          </div>
          <div className="flex items-center gap-2.5 shrink-0 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => fetchPayments(true)}
              disabled={isRefreshing}
              className="flex items-center justify-center gap-1.5 md:gap-2 px-3.5 py-2 text-xs md:text-sm font-medium rounded-md border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] hover:bg-[var(--color-surface-hover-light)] dark:hover:bg-[var(--color-surface-hover-dark)] text-[#003E83] dark:text-blue-400 transition-colors cursor-pointer w-full sm:w-auto shadow-xs"
            >
              <RefreshCw className={`w-4 h-4 shrink-0 ${isRefreshing ? 'animate-spin text-blue-600' : ''}`} />
              <span>Refresh</span>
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
                All Transactions
              </h2>
              {totalRecords !== undefined && (
                <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-blue-50 text-[#003E83] dark:bg-blue-950/50 dark:text-blue-400 border border-blue-100 dark:border-blue-900/40">
                  {totalRecords} {totalRecords === 1 ? 'transaction' : 'transactions'}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3 self-start sm:self-auto">
              {/* Search Bar */}
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-[var(--color-text-muted-light)] dark:text-[var(--color-text-secondary-dark)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={localSearch}
                  onChange={(e) => {
                    setLocalSearch(e.target.value);
                    setCurrentPage(1);
                  }}
                  placeholder="Search ref, guest, or business..."
                  className="w-full pl-9 pr-3 py-1.5 md:py-2 text-xs md:text-sm rounded-md border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] focus:outline-none focus:ring-2 focus:ring-[var(--color-input)] focus:border-transparent"
                />
              </div>

              {/* Method Filter */}
              <div className="relative">
                <select
                  value={methodFilter}
                  onChange={(e) => {
                    setMethodFilter(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="appearance-none w-full sm:w-auto pl-3 pr-8 py-1.5 md:py-2 border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--color-input)] focus:border-transparent bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] text-xs md:text-sm cursor-pointer shadow-xs font-medium"
                >
                  <option value="all">All Gateways</option>
                  <option value="khqr">KHQR / Bakong</option>
                  <option value="aba">ABA PayWay</option>
                  <option value="card">Cards</option>
                </select>
                <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--color-text-muted-light)] dark:text-[var(--color-text-secondary-dark)] pointer-events-none" />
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
                  <option value="paid">Paid</option>
                  <option value="pending">Pending</option>
                  <option value="failed">Failed</option>
                  <option value="refunded">Refunded</option>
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
                  PAYMENT REF
                </th>
                <th className="px-4 py-3.5 text-left text-xs font-medium text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] uppercase tracking-wider whitespace-nowrap">
                  BOOKING REF
                </th>
                <th className="px-4 py-3.5 text-left text-xs font-medium text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] uppercase tracking-wider whitespace-nowrap">
                  GUEST & PARTNER
                </th>
                <th className="px-4 py-3.5 text-left text-xs font-medium text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] uppercase tracking-wider whitespace-nowrap">
                  GATEWAY METHOD
                </th>
                <th className="px-4 py-3.5 text-right text-xs font-medium text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] uppercase tracking-wider whitespace-nowrap">
                  AMOUNT
                </th>
                <th className="px-4 py-3.5 text-right text-xs font-medium text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] uppercase tracking-wider whitespace-nowrap">
                  COMMISSION
                </th>
                <th className="px-4 py-3.5 text-center text-xs font-medium text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] uppercase tracking-wider whitespace-nowrap">
                  STATUS
                </th>
                <th className="px-4 py-3.5 text-left text-xs font-medium text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] uppercase tracking-wider whitespace-nowrap">
                  DATE
                </th>
                <th className="px-4 py-3.5 text-right text-xs font-medium text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] uppercase tracking-wider whitespace-nowrap">
                  ACTION
                </th>
              </tr>
            </thead>
            <tbody className="bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] divide-y divide-[var(--color-border-light)] dark:divide-[var(--color-border-dark)]">
              {loading ? (
                <tr>
                  <td colSpan={10} className="text-center py-12 text-[var(--color-text-muted-light)]">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-[#003E83]" />
                    <span>Loading payment transactions ledger...</span>
                  </td>
                </tr>
              ) : paginatedPayments.length === 0 ? (
                <tr>
                  <td colSpan={10} className="text-center py-12 px-4">
                    <CreditCard className="w-12 h-12 text-[#003E83] mx-auto mb-2 opacity-80" />
                    <h3 className="text-base font-semibold text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] mb-1">
                      No transactions found
                    </h3>
                    <p className="text-xs text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)]">
                      No customer booking payments match your current query or filters.
                    </p>
                  </td>
                </tr>
              ) : (
                paginatedPayments.map((p, index) => {
                  return (
                    <tr key={p.id} className="hover:bg-[var(--color-surface-hover-light)] dark:hover:bg-[var(--color-surface-hover-dark)]/50 transition-colors">
                      <td className="pl-4 pr-2 py-3.5 whitespace-nowrap text-xs font-medium text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] font-mono text-center">
                        {startIndex + index + 1}
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleCopyCode(p.payment_reference)}
                          className="inline-flex items-center gap-1.5 font-mono text-xs font-bold bg-blue-50 dark:bg-blue-950/60 text-[#003E83] dark:text-blue-400 border border-blue-100 dark:border-blue-900/40 px-2 py-1 rounded-md hover:bg-blue-100 transition-colors cursor-pointer"
                          title="Click to copy payment reference"
                        >
                          <span>{p.payment_reference || `PAY-${p.id}`}</span>
                          {copiedCode === p.payment_reference ? (
                            <Check className="w-3 h-3 text-emerald-500" />
                          ) : (
                            <Copy className="w-3 h-3 text-slate-400" />
                          )}
                        </button>
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span className="font-mono text-xs font-semibold text-[var(--color-text-primary-light)] dark:text-[var(--color-white)]">
                          {p.booking?.booking_reference || `#${p.booking_id}`}
                        </span>
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="text-xs font-semibold text-[var(--color-text-primary-light)] dark:text-[var(--color-white)] truncate max-w-xs">
                          {p.customer_name || p.booking?.customer_name || 'Guest'}
                        </div>
                        <div className="text-[11px] text-[var(--color-text-muted-light)] dark:text-[var(--color-text-secondary-dark)] flex items-center gap-1 mt-0.5 truncate max-w-xs">
                          <Building2 className="w-3 h-3 text-[#003E83] dark:text-blue-400 shrink-0" />
                          <span className="truncate">{p.business?.name || 'Hospitality Partner'}</span>
                        </div>
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap">
                        {getMethodBadge(p.payment_method)}
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap text-right">
                        <div className="text-xs font-black text-emerald-600 dark:text-emerald-400">
                          ${Number(p.amount || 0).toFixed(2)}
                        </div>
                        <div className="text-[10px] text-[var(--color-text-muted-light)] dark:text-[var(--color-text-secondary-dark)] uppercase">
                          {p.currency || 'USD'}
                        </div>
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap text-right">
                        <div className="text-xs font-bold text-[#003E83] dark:text-blue-400">
                          ${Number(p.commission_fee || (p.amount * 0.1)).toFixed(2)}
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
                        <button
                          type="button"
                          onClick={() => setSelectedPayment(p)}
                          className="p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-zinc-800 text-[var(--color-text-secondary-light)] hover:text-[#003E83] dark:hover:text-blue-400 transition-colors cursor-pointer"
                          title="View Transaction Details"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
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

      {/* Details Modal */}
      {selectedPayment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-alert-backdrop">
          <div className="w-full max-w-lg rounded-md bg-[var(--color-white)] dark:bg-[var(--color-bg-dark)] border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] shadow-2xl p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] pb-3">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-md bg-[var(--color-info-bg)] text-[#003E83] dark:text-blue-400">
                  <CreditCard className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[var(--color-text-primary-light)] dark:text-[var(--color-white)]">
                    Transaction Details
                  </h3>
                  <p className="text-[11px] text-[var(--color-text-muted-light)] dark:text-[var(--color-text-secondary-dark)]">
                    {selectedPayment.payment_reference}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSelectedPayment(null)}
                className="p-1 rounded-md text-[var(--color-text-muted-light)] hover:text-[var(--color-text-primary-light)] dark:hover:text-white transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 bg-[var(--color-surface-hover-light)]/60 dark:bg-zinc-800/40 rounded-md space-y-2.5 border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)]">
              <div className="flex justify-between items-center">
                <span className="text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)]">Payment Reference:</span>
                <span className="font-mono font-bold text-[var(--color-text-primary-light)] dark:text-[var(--color-white)]">{selectedPayment.payment_reference}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)]">Booking Reference:</span>
                <span className="font-mono font-bold text-[var(--color-text-primary-light)] dark:text-[var(--color-white)]">{selectedPayment.booking?.booking_reference || 'N/A'}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)]">Business Merchant:</span>
                <span className="font-semibold text-[var(--color-text-primary-light)] dark:text-[var(--color-white)]">{selectedPayment.business?.name || 'Partner'}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)]">Customer / Traveler:</span>
                <span className="font-semibold text-[var(--color-text-primary-light)] dark:text-[var(--color-white)]">{selectedPayment.customer_name || selectedPayment.booking?.customer_name || 'Guest'}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)]">Gateway Method:</span>
                <span>{getMethodBadge(selectedPayment.payment_method)}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)]">Total Charged:</span>
                <span className="font-black text-emerald-600 dark:text-emerald-400 text-sm">${Number(selectedPayment.amount).toFixed(2)} USD</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)]">Platform Commission (Deducted):</span>
                <span className="font-bold text-[#003E83] dark:text-blue-400">${Number(selectedPayment.commission_fee || (selectedPayment.amount * 0.1)).toFixed(2)} USD</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)]">Transaction Status:</span>
                <span>{getStatusBadge(selectedPayment.status)}</span>
              </div>
              {selectedPayment.paid_at && (
                <div className="flex justify-between items-center">
                  <span className="text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)]">Paid Timestamp:</span>
                  <span className="font-mono text-[var(--color-text-primary-light)] dark:text-[var(--color-white)]">{new Date(selectedPayment.paid_at).toLocaleString()}</span>
                </div>
              )}
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedPayment(null)}
                className="px-4 py-2 text-xs md:text-sm font-medium rounded-md border border-[var(--color-border-subtle-light)] dark:border-[var(--color-border-dark)] text-[var(--color-text-secondary-light)] dark:text-[var(--color-text-secondary-dark)] hover:bg-[var(--color-surface-hover-light)] dark:hover:bg-[var(--color-surface-hover-dark)] transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
