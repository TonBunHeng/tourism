import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { 
  DollarSign, 
  ArrowUpRight, 
  Clock, 
  CheckCircle2, 
  AlertCircle, 
  Building2, 
  CreditCard, 
  Download, 
  ShieldCheck,
  TrendingUp,
  Percent,
  RefreshCw,
  ChevronDown,
  X
} from 'lucide-react';
import businessOwnerService from '../../services/businessOwnerService';
import { useAlert } from '../../context/AlertContext';
import LoadingSpinner, { CircularSpinner } from '../../components/common/LoadingSpinner';
import EmptyState from '../../components/common/EmptyState';
import Badge from '../../components/common/Badge';
import ModalPortal from '../../components/common/ModalPortal';
import { setPageTitle } from '../../utils/PagesTitle';
import useRealtimeSync from '../../hooks/useRealtimeSync';

export default function Payouts() {
  const { showSuccess, showError } = useAlert();

  const [finances, setFinances] = useState(null);
  const [payoutsList, setPayoutsList] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Request Payout Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const [payoutMethod, setPayoutMethod] = useState('bakong');
  const [accountName, setAccountName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    setPageTitle('Finances & Business Payouts');
  }, []);

  const fetchData = useCallback(async (isManual = false, isSilent = false) => {
    if (isManual) setIsRefreshing(true);
    else if (!isSilent) setIsLoading(true);
    try {
      const [finRes, payRes] = await Promise.allSettled([
        businessOwnerService.getFinances(),
        businessOwnerService.getPayouts(),
      ]);

      if (finRes.status === 'fulfilled' && finRes.value?.success) {
        setFinances(finRes.value.data);
      }
      if (payRes.status === 'fulfilled' && payRes.value?.success) {
        setPayoutsList(payRes.value.data?.payouts || payRes.value.data || []);
      }
    } catch (err) {
      console.error('Failed to load finances:', err);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useRealtimeSync(
    () => fetchData(false, true),
    15000,
    ['payout_updated', 'payment_updated', 'booking_updated']
  );

  const availableBalance = Number(finances?.balance?.available_balance || finances?.available_balance || 0);

  const handleOpenRequest = () => {
    setAmount('');
    setPayoutMethod('bakong');
    setAccountName('');
    setAccountNumber('');
    setNotes('');
    setIsModalOpen(true);
  };

  const handleSubmitPayout = async (e) => {
    e.preventDefault();
    const withdrawAmount = parseFloat(amount);

    if (isNaN(withdrawAmount) || withdrawAmount <= 0) {
      showError('Please enter a valid payout amount.');
      return;
    }

    if (withdrawAmount > availableBalance) {
      showError(`Requested amount ($${withdrawAmount.toFixed(2)}) exceeds available balance ($${availableBalance.toFixed(2)}).`);
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        amount: withdrawAmount,
        payout_method: payoutMethod,
        bank_name: payoutMethod === 'bakong' ? 'Bakong Wallet' : payoutMethod === 'aba_account' ? 'ABA Bank' : 'ACLEDA Bank',
        bank_account_name: accountName.trim(),
        bank_account_number: accountNumber.trim(),
        notes: notes.trim() || undefined,
      };

      const res = await businessOwnerService.requestPayout(payload);
      if (res?.success) {
        showSuccess('Payout request submitted successfully! Platform finance team will process settlement.', 'Payout Requested');
        setIsModalOpen(false);
        fetchData();
      } else {
        showError(res?.message || 'Failed to submit payout request.');
      }
    } catch (err) {
      showError(err?.message || 'Unable to submit payout request.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const getStatusBadge = (status) => {
    switch ((status || '').toLowerCase()) {
      case 'completed':
        return <Badge variant="success" size="xs">Completed</Badge>;
      case 'approved':
        return <Badge variant="info" size="xs">Approved</Badge>;
      case 'rejected':
        return <Badge variant="danger" size="xs">Rejected</Badge>;
      default:
        return <Badge variant="warning" size="xs">Pending Review</Badge>;
    }
  };

  const statsList = useMemo(() => {
    return [
      {
        title: 'Available Balance',
        value: `$${availableBalance.toFixed(2)} USD`,
        subtext: 'Ready for bank withdrawal',
        icon: DollarSign,
        color: 'text-emerald-600 dark:text-emerald-400',
        bg: 'bg-emerald-50 dark:bg-emerald-950/40',
        valueColor: 'text-emerald-600 dark:text-emerald-400',
      },
      {
        title: 'Gross Volume',
        value: `$${Number(finances?.balance?.gross_revenue || finances?.gross_revenue || 0).toFixed(2)}`,
        subtext: 'Total customer booking sales',
        icon: TrendingUp,
        color: 'text-blue-600 dark:text-blue-400',
        bg: 'bg-blue-50 dark:bg-blue-950/40',
      },
      {
        title: 'Platform Commission',
        value: `$${Number(finances?.balance?.total_commission_paid || finances?.total_commission || 0).toFixed(2)}`,
        subtext: 'Standard Angkor Verse rate',
        icon: Percent,
        color: 'text-amber-600 dark:text-amber-400',
        bg: 'bg-amber-50 dark:bg-amber-950/40',
      },
      {
        title: 'Total Withdrawn',
        value: `$${Number(finances?.balance?.total_withdrawn || finances?.total_withdrawn || 0).toFixed(2)}`,
        subtext: 'Settled to your bank accounts',
        icon: CheckCircle2,
        color: 'text-purple-600 dark:text-purple-400',
        bg: 'bg-purple-50 dark:bg-purple-950/40',
      },
    ];
  }, [availableBalance, finances]);

  return (
    <div className="flex flex-col">
      {/* Page Header (matching tourism-admin standard) */}
      <div className="mb-6 md:mb-8">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white tracking-tight">
              Earnings & Business Payouts
            </h1>
            <p className="text-xs sm:text-sm text-gray-500 dark:text-zinc-400 mt-1">
              Track customer booking payments, platform commission deductions, and withdraw net earnings to your bank account.
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0 self-start sm:self-auto">
            <button
              type="button"
              onClick={handleOpenRequest}
              disabled={availableBalance <= 0}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#003E83] hover:bg-[#002e62] text-white text-xs sm:text-sm font-medium shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
            >
              <ArrowUpRight size={15} />
              <span>Request Payout</span>
            </button>
          </div>
        </div>
      </div>

      {/* Financial KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6 sm:mb-8">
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
                  <p className={`text-lg md:text-xl font-bold mt-1 tracking-tight ${stat.valueColor || 'text-gray-900 dark:text-white'}`}>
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

      {/* Payouts History Section */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-gray-900 dark:text-white tracking-tight">
            Withdrawal & Settlement History
          </h2>
          <span className="text-xs text-gray-500 dark:text-zinc-400 font-medium">
            {payoutsList.length} transaction{payoutsList.length !== 1 ? 's' : ''}
          </span>
        </div>

        {isLoading ? (
          <div className="py-16">
            <LoadingSpinner text="Retrieving payout history..." />
          </div>
        ) : payoutsList.length === 0 ? (
          <EmptyState
            icon={DollarSign}
            title="No payout transactions yet"
            description="When you request net earnings withdrawals, they will appear here with settlement references."
            action={
              <button
                type="button"
                onClick={handleOpenRequest}
                disabled={availableBalance <= 0}
                className="px-3.5 py-2 rounded-md bg-[#003E83] hover:bg-[#002e62] text-white text-xs font-medium shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
              >
                Request First Payout
              </button>
            }
          />
        ) : (
          <div className="rounded-md bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-gray-50/80 dark:bg-zinc-800/60 text-gray-500 dark:text-zinc-400 font-semibold border-b border-gray-200 dark:border-zinc-800 uppercase tracking-wider text-[11px]">
                  <tr>
                    <th className="py-3 px-4 sm:px-6 whitespace-nowrap">Reference</th>
                    <th className="py-3 px-4 whitespace-nowrap">Amount</th>
                    <th className="py-3 px-4 whitespace-nowrap">Destination Method</th>
                    <th className="py-3 px-4 whitespace-nowrap">Account Details</th>
                    <th className="py-3 px-4 whitespace-nowrap">Date Requested</th>
                    <th className="py-3 px-4 text-center whitespace-nowrap">Status</th>
                    <th className="py-3 px-4 sm:px-6 text-right whitespace-nowrap">Settlement Trace</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-zinc-800 text-gray-700 dark:text-zinc-300">
                  {payoutsList.map((p) => (
                    <tr key={p.id} className="hover:bg-gray-50/70 dark:hover:bg-zinc-800/50 transition-colors">
                      <td className="py-3.5 px-4 sm:px-6 font-mono font-bold text-gray-900 dark:text-white">
                        {p.payout_reference || `PO-${p.id}`}
                      </td>
                      <td className="py-3.5 px-4 font-bold text-gray-900 dark:text-white text-xs sm:text-sm">
                        ${Number(p.amount).toFixed(2)} USD
                      </td>
                      <td className="py-3.5 px-4 capitalize font-medium text-gray-700 dark:text-zinc-300">
                        {p.payout_method?.replace(/_/g, ' ') || 'Bank Transfer'}
                      </td>
                      <td className="py-3.5 px-4 text-gray-600 dark:text-zinc-400">
                        <div className="font-medium text-gray-900 dark:text-white">{p.bank_account_name || 'N/A'}</div>
                        <div className="font-mono text-[11px] text-gray-400 dark:text-zinc-500">{p.bank_account_number || p.bank_name}</div>
                      </td>
                      <td className="py-3.5 px-4 text-gray-500 dark:text-zinc-400">
                        {p.created_at ? new Date(p.created_at).toLocaleDateString() : 'Recent'}
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        {getStatusBadge(p.status)}
                      </td>
                      <td className="py-3.5 px-4 sm:px-6 text-right font-mono text-[11px] text-gray-500">
                        {p.settlement_reference ? (
                          <span className="text-emerald-600 dark:text-emerald-400 font-bold">{p.settlement_reference}</span>
                        ) : p.status === 'rejected' ? (
                          <span className="text-rose-500 italic">{p.rejection_reason || 'Rejected'}</span>
                        ) : (
                          <span className="text-gray-400 dark:text-zinc-500 italic">Processing</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Request Payout Modal */}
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
                  <ArrowUpRight size={16} className="text-[#003E83] dark:text-blue-400 shrink-0" />
                  <h3 className="text-base font-bold text-gray-900 dark:text-white truncate">
                    Request Net Earnings Payout
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="p-1.5 rounded-md text-gray-400 dark:text-zinc-500 hover:text-gray-600 dark:hover:text-zinc-200 hover:bg-gray-100 dark:hover:bg-zinc-800 transition cursor-pointer shrink-0"
                  aria-label="Close payout modal"
                >
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={handleSubmitPayout} className="p-5 space-y-3.5 overflow-y-auto flex-1 text-xs">
                <div className="p-3 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200/60 dark:border-emerald-800/50 rounded-md flex items-center justify-between gap-2">
                  <span className="text-emerald-800 dark:text-emerald-300 font-medium">Available Withdrawable Balance:</span>
                  <span className="font-bold text-emerald-700 dark:text-emerald-400 text-sm shrink-0">
                    ${availableBalance.toFixed(2)} USD
                  </span>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 dark:text-zinc-300 mb-1">
                    Withdrawal Amount (USD) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="5"
                    max={availableBalance}
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="e.g. 250.00"
                    className="w-full px-3 py-1.5 rounded-md bg-gray-50 dark:bg-zinc-800 border border-gray-200 dark:border-zinc-700 text-xs sm:text-sm font-mono text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-zinc-500 focus:outline-none focus:ring-1 focus:ring-[#003E83] dark:focus:ring-blue-500 transition"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 dark:text-zinc-300 mb-1">
                    Payout Method
                  </label>
                  <div className="relative">
                    <select
                      value={payoutMethod}
                      onChange={(e) => setPayoutMethod(e.target.value)}
                      className="appearance-none w-full pl-3 pr-8 py-1.5 rounded-md bg-gray-50 dark:bg-zinc-800 border border-gray-200 dark:border-zinc-700 text-xs sm:text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-[#003E83] dark:focus:ring-blue-500 cursor-pointer transition"
                    >
                      <option value="bakong">Bakong Wallet / KHQR Account</option>
                      <option value="aba_account">ABA Bank Account</option>
                      <option value="bank_transfer">ACLEDA / Local Commercial Bank</option>
                    </select>
                    <ChevronDown size={14} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 dark:text-zinc-500" />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-zinc-300 mb-1">
                      Account Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={accountName}
                      onChange={(e) => setAccountName(e.target.value)}
                      placeholder="Full Name on Account"
                      className="w-full px-3 py-1.5 rounded-md bg-gray-50 dark:bg-zinc-800 border border-gray-200 dark:border-zinc-700 text-xs sm:text-sm text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-zinc-500 focus:outline-none focus:ring-1 focus:ring-[#003E83] dark:focus:ring-blue-500 transition"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-zinc-300 mb-1">
                      Account Number / ID <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={accountNumber}
                      onChange={(e) => setAccountNumber(e.target.value)}
                      placeholder={payoutMethod === 'bakong' ? 'e.g. phone or user@devb' : 'e.g. 001 234 567'}
                      className="w-full px-3 py-1.5 rounded-md bg-gray-50 dark:bg-zinc-800 border border-gray-200 dark:border-zinc-700 text-xs sm:text-sm font-mono text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-zinc-500 focus:outline-none focus:ring-1 focus:ring-[#003E83] dark:focus:ring-blue-500 transition"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 dark:text-zinc-300 mb-1">
                    Settlement Notes / Remarks
                  </label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Optional bank transfer instructions or memo..."
                    className="w-full px-3 py-1.5 rounded-md bg-gray-50 dark:bg-zinc-800 border border-gray-200 dark:border-zinc-700 text-xs sm:text-sm text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-zinc-500 focus:outline-none focus:ring-1 focus:ring-[#003E83] dark:focus:ring-blue-500 transition resize-none leading-relaxed"
                  />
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
                    {isSubmitting ? 'Submitting...' : 'Submit Payout Request'}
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
