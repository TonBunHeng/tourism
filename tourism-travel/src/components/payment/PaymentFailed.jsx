import { XCircle, RefreshCw, AlertTriangle, ArrowLeft } from 'lucide-react';
import { CircularSpinner } from '../common/LoadingSpinner';

export default function PaymentFailed({
  errorMessage = 'The bank declined this transaction or connection timed out.',
  onRetry,
  onCancel,
  isRetrying = false,
}) {
  return (
    <div className="p-6 rounded-md bg-white dark:bg-zinc-900 border border-rose-200 dark:border-rose-900/60 text-center space-y-5 animate-fade-in">
      <div className="mx-auto w-14 h-14 rounded-full bg-rose-100 dark:bg-rose-950/70 text-rose-600 dark:text-rose-400 flex items-center justify-center shadow-inner">
        <XCircle size={32} />
      </div>

      <div className="space-y-1">
        <h3 className="text-lg font-black text-slate-900 dark:text-white tracking-tight">
          Payment Was Not Completed
        </h3>
        <p className="text-xs text-rose-600 dark:text-rose-400 max-w-sm mx-auto font-medium">
          {errorMessage}
        </p>
      </div>

      <div className="p-3.5 rounded-md bg-slate-50 dark:bg-zinc-800/60 border border-slate-200 dark:border-zinc-700/80 text-xs text-slate-600 dark:text-zinc-300 max-w-md mx-auto text-left space-y-1.5">
        <div className="font-bold text-slate-800 dark:text-white flex items-center gap-1.5">
          <AlertTriangle size={13} className="text-amber-500" />
          <span>Possible Reasons:</span>
        </div>
        <ul className="list-disc list-inside space-y-0.5 text-[11px] text-slate-500 dark:text-zinc-400 pl-1">
          <li>Card authorization declined by issuing bank</li>
          <li>Insufficient funds or account transfer limit exceeded</li>
          <li>Cancelled during 3D-Secure authentication</li>
          <li>Session connection timed out</li>
        </ul>
      </div>

      <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
        {onRetry && (
          <button
            type="button"
            disabled={isRetrying}
            onClick={onRetry}
            className="w-full sm:w-auto px-5 py-2.5 rounded-md bg-[#002D62] hover:bg-[#001f44] text-white font-bold text-xs transition shadow-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {isRetrying ? (
              <>
                <CircularSpinner size={13} className="text-white" />
                <span>Creating Fresh Session...</span>
              </>
            ) : (
              <>
                <RefreshCw size={13} />
                <span>Try Again / Refresh Payment</span>
              </>
            )}
          </button>
        )}

        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="w-full sm:w-auto px-5 py-2.5 rounded-md border border-slate-200 dark:border-zinc-700 text-slate-700 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800 font-bold text-xs transition flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft size={13} />
            <span>Return to Booking</span>
          </button>
        )}
      </div>
    </div>
  );
}
