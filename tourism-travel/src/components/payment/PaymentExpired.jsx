import { Clock, RefreshCw, ArrowLeft } from 'lucide-react';
import { CircularSpinner } from '../common/LoadingSpinner';

export default function PaymentExpired({
  onRefresh,
  onCancel,
  isRefreshing = false,
}) {
  return (
    <div className="p-6 rounded-md bg-white dark:bg-zinc-900 border border-amber-200 dark:border-amber-900/60 text-center space-y-5 animate-fade-in">
      <div className="mx-auto w-14 h-14 rounded-full bg-amber-100 dark:bg-amber-950/70 text-amber-600 dark:text-amber-400 flex items-center justify-center shadow-inner">
        <Clock size={32} />
      </div>

      <div className="space-y-1">
        <h3 className="text-lg font-black text-slate-900 dark:text-white tracking-tight">
          Payment Code Expired
        </h3>
        <p className="text-xs text-slate-500 dark:text-zinc-400 max-w-sm mx-auto">
          For your banking security, ABA PayWay dynamic QR codes have a 15-minute validity window. Please generate a new QR code to continue.
        </p>
      </div>

      <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
        {onRefresh && (
          <button
            type="button"
            disabled={isRefreshing}
            onClick={onRefresh}
            className="w-full sm:w-auto px-5 py-2.5 rounded-md bg-[#002D62] hover:bg-[#001f44] text-white font-bold text-xs transition shadow-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {isRefreshing ? (
              <>
                <CircularSpinner size={13} className="text-white" />
                <span>Generating New QR...</span>
              </>
            ) : (
              <>
                <RefreshCw size={13} />
                <span>Generate New Dynamic QR</span>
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
            <span>Cancel</span>
          </button>
        )}
      </div>
    </div>
  );
}
