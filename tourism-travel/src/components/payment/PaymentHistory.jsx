import { useState, useEffect } from 'react';
import { CreditCard, QrCode, CheckCircle2, Clock, AlertCircle, ArrowUpRight, Receipt, Eye } from 'lucide-react';
import travelService from '../../services/travelService';
import PaymentStatus from './PaymentStatus';
import { CircularSpinner } from '../common/LoadingSpinner';

export default function PaymentHistory({ onSelectPayment }) {
  const [payments, setPayments] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let isMounted = true;
    setIsLoading(true);

    travelService
      .getPayments()
      .then((res) => {
        if (!isMounted) return;
        if (res?.success) {
          setPayments(res.data?.payments || []);
        }
      })
      .catch((err) => {
        if (!isMounted) return;
        setError(err?.message || 'Unable to load payment history.');
      })
      .finally(() => {
        if (isMounted) setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  if (isLoading) {
    return (
      <div className="p-8 text-center space-y-3">
        <CircularSpinner size={24} className="text-[#002D62] dark:text-blue-400 mx-auto" />
        <p className="text-xs text-slate-500">Loading payment receipts...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6 text-center text-xs text-rose-600 bg-rose-50 dark:bg-rose-950/40 rounded-md border border-rose-200">
        {error}
      </div>
    );
  }

  if (!payments || payments.length === 0) {
    return (
      <div className="p-8 text-center rounded-md bg-slate-50 dark:bg-zinc-800/40 border border-slate-200 dark:border-zinc-800 space-y-2">
        <Receipt size={32} className="mx-auto text-slate-400" />
        <h4 className="text-sm font-bold text-slate-700 dark:text-zinc-200">No Payment History</h4>
        <p className="text-xs text-slate-400 max-w-xs mx-auto">
          Completed payments via ABA KHQR and Credit/Debit cards will appear here.
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto border border-slate-200 dark:border-zinc-800 rounded-md">
      <table className="w-full text-left text-xs text-slate-700 dark:text-zinc-300">
        <thead className="bg-slate-50 dark:bg-zinc-800/60 border-b border-slate-200 dark:border-zinc-800 font-bold uppercase text-[10px] text-slate-500 tracking-wider">
          <tr>
            <th className="px-4 py-3">Reference / Tx ID</th>
            <th className="px-4 py-3">Booking</th>
            <th className="px-4 py-3">Method</th>
            <th className="px-4 py-3">Amount</th>
            <th className="px-4 py-3">Status</th>
            <th className="px-4 py-3">Date</th>
            <th className="px-4 py-3 text-right">Action</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
          {payments.map((p) => {
            const isKhqr = p.payment_method === 'abapay_khqr' || p.payment_method === 'khqr';
            return (
              <tr key={p.id} className="hover:bg-slate-50/50 dark:hover:bg-zinc-800/40 transition">
                <td className="px-4 py-3 font-mono font-bold text-slate-900 dark:text-white">
                  {p.payment_reference}
                </td>
                <td className="px-4 py-3">
                  <div className="font-semibold text-slate-800 dark:text-zinc-200">
                    {p.booking?.business?.name || 'Experience'}
                  </div>
                  <div className="text-[10px] text-slate-400 font-mono">
                    #{p.booking?.booking_reference || p.booking_id}
                  </div>
                </td>
                <td className="px-4 py-3">
                  <span className="inline-flex items-center gap-1 font-semibold text-[11px]">
                    {isKhqr ? (
                      <QrCode size={13} className="text-red-600" />
                    ) : (
                      <CreditCard size={13} className="text-blue-600" />
                    )}
                    <span>{isKhqr ? 'ABA KHQR' : 'Credit / Debit Card'}</span>
                  </span>
                </td>
                <td className="px-4 py-3 font-black text-slate-900 dark:text-white">
                  ${Number(p.amount).toFixed(2)} {p.currency || 'USD'}
                </td>
                <td className="px-4 py-3">
                  <PaymentStatus status={p.status} />
                </td>
                <td className="px-4 py-3 text-slate-500 dark:text-zinc-400 whitespace-nowrap">
                  {p.created_at ? new Date(p.created_at).toLocaleDateString() : 'N/A'}
                </td>
                <td className="px-4 py-3 text-right">
                  {onSelectPayment && (
                    <button
                      type="button"
                      onClick={() => onSelectPayment(p)}
                      className="p-1 rounded text-[#002D62] dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950 transition cursor-pointer"
                      title="View Details"
                    >
                      <Eye size={14} />
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
