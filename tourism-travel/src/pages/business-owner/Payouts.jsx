import React, { useState, useEffect, useCallback } from 'react';
import { 
  DollarSign, 
  ArrowUpRight, 
  Clock, 
  CheckCircle2, 
  AlertCircle, 
  Building2, 
  CreditCard, 
  Download, 
  X,
  ShieldCheck,
  TrendingUp,
  Percent
} from 'lucide-react';
import businessOwnerService from '../../services/businessOwnerService';
import { useAlert } from '../../context/AlertContext';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import EmptyState from '../../components/common/EmptyState';
import Badge from '../../components/common/Badge';
import ModalPortal from '../../components/common/ModalPortal';
import { setPageTitle } from '../../utils/PagesTitle';

export default function Payouts() {
  const { showSuccess, showError } = useAlert();

  const [finances, setFinances] = useState(null);
  const [payoutsList, setPayoutsList] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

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

  const fetchData = useCallback(async () => {
    setIsLoading(true);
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
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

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
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400">Completed</span>;
      case 'approved':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400">Approved</span>;
      case 'rejected':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400">Rejected</span>;
      default:
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400">Pending Review</span>;
    }
  };

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="text-xs font-semibold text-[#002D62] dark:text-blue-400 uppercase tracking-wider mb-1">
            Financial Management & Treasury
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
            Earnings & Business Payouts
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-zinc-400 mt-1">
            Track customer booking payments, platform commission deductions, and withdraw net earnings to your bank account.
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenRequest}
          disabled={availableBalance <= 0}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-sm bg-[#002D62] hover:bg-[#001f44] text-white text-xs font-bold shadow-sm transition self-start sm:self-auto disabled:opacity-50 cursor-pointer"
        >
          <ArrowUpRight size={15} />
          <span>Request Payout</span>
        </button>
      </div>

      {/* Financial KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="p-5 rounded-sm bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 shadow-xs">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-bold uppercase tracking-wider">Available Balance</span>
            <DollarSign size={18} className="text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-black text-emerald-600 dark:text-emerald-400">
            ${availableBalance.toFixed(2)} USD
          </div>
          <div className="text-[11px] text-slate-400 mt-1">Ready for bank withdrawal</div>
        </div>

        <div className="p-5 rounded-sm bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 shadow-xs">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-bold uppercase tracking-wider">Gross Volume</span>
            <TrendingUp size={18} className="text-[#002D62] dark:text-blue-400" />
          </div>
          <div className="mt-2 text-2xl font-black text-slate-900 dark:text-white">
            ${Number(finances?.balance?.gross_revenue || finances?.gross_revenue || 0).toFixed(2)}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">Total customer booking sales</div>
        </div>

        <div className="p-5 rounded-sm bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 shadow-xs">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-bold uppercase tracking-wider">Platform Commission</span>
            <Percent size={18} className="text-amber-600" />
          </div>
          <div className="mt-2 text-2xl font-black text-slate-900 dark:text-white">
            ${Number(finances?.balance?.total_commission_paid || finances?.total_commission || 0).toFixed(2)}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">Standard Angkor Verse rate</div>
        </div>

        <div className="p-5 rounded-sm bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 shadow-xs">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-bold uppercase tracking-wider">Total Withdrawn</span>
            <CheckCircle2 size={18} className="text-blue-600" />
          </div>
          <div className="mt-2 text-2xl font-black text-slate-900 dark:text-white">
            ${Number(finances?.balance?.total_withdrawn || finances?.total_withdrawn || 0).toFixed(2)}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">Settled to your bank accounts</div>
        </div>
      </div>

      {/* Payouts History Table */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-extrabold text-base text-slate-900 dark:text-white">
            Withdrawal & Settlement History
          </h3>
          <span className="text-xs text-slate-500 font-medium">
            {payoutsList.length} transaction{payoutsList.length !== 1 ? 's' : ''}
          </span>
        </div>

        {isLoading ? (
          <LoadingSpinner text="Loading payout history..." />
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
                className="px-4 py-2 rounded-sm bg-[#002D62] text-white text-xs font-bold shadow-sm disabled:opacity-50"
              >
                Request First Payout
              </button>
            }
          />
        ) : (
          <div className="rounded-sm bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-zinc-800/80 text-[10px] font-bold text-slate-500 uppercase border-b border-slate-200 dark:border-zinc-800">
                  <tr>
                    <th className="px-5 py-3">Reference</th>
                    <th className="px-4 py-3">Amount</th>
                    <th className="px-4 py-3">Destination Method</th>
                    <th className="px-4 py-3">Account Details</th>
                    <th className="px-4 py-3">Date Requested</th>
                    <th className="px-4 py-3 text-center">Status</th>
                    <th className="px-5 py-3 text-right">Settlement Trace</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                  {payoutsList.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/50 dark:hover:bg-zinc-800/50 transition">
                      <td className="px-5 py-3.5 font-mono font-bold text-slate-900 dark:text-white">
                        {p.payout_reference || `PO-${p.id}`}
                      </td>
                      <td className="px-4 py-3.5 font-black text-slate-900 dark:text-white text-sm">
                        ${Number(p.amount).toFixed(2)} USD
                      </td>
                      <td className="px-4 py-3.5 capitalize font-semibold text-slate-700 dark:text-zinc-300">
                        {p.payout_method?.replace(/_/g, ' ') || 'Bank Transfer'}
                      </td>
                      <td className="px-4 py-3.5 text-slate-600 dark:text-zinc-400">
                        <div className="font-semibold text-slate-800 dark:text-zinc-200">{p.bank_account_name || 'N/A'}</div>
                        <div className="font-mono text-[11px] text-slate-400">{p.bank_account_number || p.bank_name}</div>
                      </td>
                      <td className="px-4 py-3.5 text-slate-500">
                        {p.created_at ? new Date(p.created_at).toLocaleDateString() : 'Recent'}
                      </td>
                      <td className="px-4 py-3.5 text-center">
                        {getStatusBadge(p.status)}
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono text-[11px] text-slate-500">
                        {p.settlement_reference ? (
                          <span className="text-emerald-600 dark:text-emerald-400 font-bold">{p.settlement_reference}</span>
                        ) : p.status === 'rejected' ? (
                          <span className="text-rose-500 italic">{p.rejection_reason || 'Rejected'}</span>
                        ) : (
                          <span className="text-slate-400 italic">Processing</span>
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
          <div className="fixed inset-0 z-[9990] flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm animate-alert-backdrop">
          <div className="w-full max-w-lg rounded-sm bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-800/40">
              <div className="flex items-center gap-2">
                <ArrowUpRight size={18} className="text-[#002D62] dark:text-blue-400" />
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  Request Net Earnings Payout
                </h3>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1 rounded-sm text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmitPayout} className="p-6 space-y-4 overflow-y-auto flex-1 text-xs">
              <div className="p-3 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 rounded-sm flex items-center justify-between">
                <span className="text-emerald-800 dark:text-emerald-300 font-medium">Available Withdrawable Balance:</span>
                <span className="font-black text-emerald-700 dark:text-emerald-400 text-sm">
                  ${availableBalance.toFixed(2)} USD
                </span>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-zinc-300 mb-1">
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
                  className="w-full px-3 py-2 rounded-sm bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#002D62]"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-zinc-300 mb-1">
                  Payout Method
                </label>
                <select
                  value={payoutMethod}
                  onChange={(e) => setPayoutMethod(e.target.value)}
                  className="w-full px-3 py-2 rounded-sm bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#002D62]"
                >
                  <option value="bakong">Bakong Wallet / KHQR Account</option>
                  <option value="aba_account">ABA Bank Account</option>
                  <option value="bank_transfer">ACLEDA / Local Commercial Bank</option>
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-zinc-300 mb-1">
                    Account Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={accountName}
                    onChange={(e) => setAccountName(e.target.value)}
                    placeholder="Full Name on Account"
                    className="w-full px-3 py-2 rounded-sm bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#002D62]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-zinc-300 mb-1">
                    Account Number / ID <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={accountNumber}
                    onChange={(e) => setAccountNumber(e.target.value)}
                    placeholder={payoutMethod === 'bakong' ? 'e.g. phone or username@devb' : 'e.g. 001 234 567'}
                    className="w-full px-3 py-2 rounded-sm bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#002D62]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-zinc-300 mb-1">
                  Settlement Notes / Remarks
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional bank transfer instructions or memo..."
                  className="w-full px-3 py-2 rounded-sm bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#002D62]"
                />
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
