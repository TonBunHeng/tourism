import { CheckCircle2, AlertCircle, Clock, XCircle, RefreshCw } from 'lucide-react';
import { CircularSpinner } from '../common/LoadingSpinner';

export default function PaymentStatus({ status = 'pending', className = '' }) {
  const normalized = (status || 'pending').toLowerCase();

  switch (normalized) {
    case 'paid':
      return (
        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-bold bg-emerald-100 dark:bg-emerald-950/70 border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 ${className}`}
        >
          <CheckCircle2 size={13} className="text-emerald-600 dark:text-emerald-400" />
          <span>PAID & CONFIRMED</span>
        </span>
      );

    case 'processing':
      return (
        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-bold bg-blue-100 dark:bg-blue-950/70 border border-blue-300 dark:border-blue-800 text-blue-800 dark:text-blue-300 ${className}`}
        >
          <CircularSpinner size={13} className="text-blue-600 dark:text-blue-400" />
          <span>VERIFYING PAYMENT</span>
        </span>
      );

    case 'failed':
      return (
        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-bold bg-rose-100 dark:bg-rose-950/70 border border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-300 ${className}`}
        >
          <XCircle size={13} className="text-rose-600 dark:text-rose-400" />
          <span>PAYMENT DECLINED</span>
        </span>
      );

    case 'expired':
      return (
        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-bold bg-amber-100 dark:bg-amber-950/70 border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 ${className}`}
        >
          <Clock size={13} className="text-amber-600 dark:text-amber-400" />
          <span>PAYMENT EXPIRED</span>
        </span>
      );

    case 'cancelled':
      return (
        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-bold bg-slate-100 dark:bg-zinc-800 border border-slate-300 dark:border-zinc-700 text-slate-700 dark:text-zinc-300 ${className}`}
        >
          <AlertCircle size={13} className="text-slate-500" />
          <span>CANCELLED</span>
        </span>
      );

    case 'pending':
    default:
      return (
        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-bold bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 ${className}`}
        >
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500" />
          </span>
          <span>AWAITING PAYMENT</span>
        </span>
      );
  }
}
