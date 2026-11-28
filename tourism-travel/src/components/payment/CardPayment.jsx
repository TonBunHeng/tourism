import { ShieldCheck, Lock, ArrowRight } from 'lucide-react';
import { CircularSpinner } from '../common/LoadingSpinner';

export default function CardPayment({
  booking,
  amount,
  currency = 'USD',
  gatewayData,
  onProceed,
  isLoading = false,
}) {
  const formattedAmount = Number(amount || 0).toFixed(2);
  const amountKhr = Math.round(Number(amount || 0) * 4100).toLocaleString();

  return (
    <div className="p-5 rounded-md bg-slate-50/70 dark:bg-zinc-800/50 border border-slate-200 dark:border-zinc-700/80 space-y-5">
      {/* Card Brands and Security Header */}
      <div className="flex items-center justify-between border-b border-slate-200 dark:border-zinc-700/80 pb-3">
        <div className="flex items-center gap-2">
          {/* Visa Logo Badge */}
          <div className="px-2.5 py-1 rounded-xs bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700 flex items-center justify-center shadow-2xs">
            <span className="font-black italic text-[#1A1F71] dark:text-blue-400 text-xs tracking-tighter">
              VISA
            </span>
          </div>

          {/* Mastercard Logo Badge */}
          <div className="px-2 py-1 rounded-xs bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700 flex items-center justify-center gap-0.5 shadow-2xs">
            <div className="w-3 h-3 rounded-full bg-[#EB001B] opacity-90" />
            <div className="w-3 h-3 rounded-full bg-[#F79E1B] opacity-90 -ml-1.5" />
          </div>

          {/* JCB Badge */}
          <div className="px-2 py-1 rounded-xs bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-700 text-[10px] font-black text-slate-700 dark:text-zinc-300">
            JCB
          </div>
        </div>

        <div className="flex items-center gap-1 text-[11px] font-bold text-slate-500 dark:text-zinc-400">
          <Lock size={12} className="text-emerald-500" />
          <span>ABA 3D-Secure 2.0</span>
        </div>
      </div>

      {/* Summary Box */}
      <div className="bg-white dark:bg-zinc-900 rounded-md border border-slate-200 dark:border-zinc-800 p-4 space-y-2.5">
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-500 dark:text-zinc-400">Booking Reference</span>
          <span className="font-mono font-bold text-slate-900 dark:text-white">
            {booking?.booking_reference || 'N/A'}
          </span>
        </div>
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-500 dark:text-zinc-400">Experience / Service</span>
          <span className="font-semibold text-slate-900 dark:text-white truncate max-w-[200px]">
            {booking?.service_name || booking?.items?.[0]?.item_name || booking?.business?.name || 'Cambodia Tourism'}
          </span>
        </div>
        <div className="pt-2 border-t border-slate-100 dark:border-zinc-800 flex items-center justify-between">
          <span className="text-xs font-bold text-slate-700 dark:text-zinc-300">Payable Amount</span>
          <div className="text-right">
            <span className="text-base font-black text-[#002D62] dark:text-blue-400">
              ${formattedAmount} {currency}
            </span>
            <div className="text-[10px] text-slate-400 font-mono">
              ≈ {amountKhr} KHR
            </div>
          </div>
        </div>
      </div>

      {/* Security Notice */}
      <div className="p-3 rounded-md bg-blue-50/60 dark:bg-blue-950/30 border border-blue-200/70 dark:border-blue-900/40 text-xs text-blue-900 dark:text-blue-200 space-y-1">
        <div className="font-bold flex items-center gap-1.5">
          <ShieldCheck size={14} className="text-blue-600 dark:text-blue-400 shrink-0" />
          <span>PCI-DSS Level 1 Hosted Bank Checkout</span>
        </div>
        <p className="text-[11px] text-blue-800/80 dark:text-blue-300/80 leading-relaxed">
          For your protection, card numbers, expiration dates, and CVVs are entered directly on ABA Bank's encrypted 3D-Secure payment page. No sensitive card data is ever stored on AngkorVerses.
        </p>
      </div>

      {/* Checkout Action */}
      <div>
        <button
          type="button"
          disabled={isLoading}
          onClick={onProceed}
          className="w-full py-3 rounded-md bg-[#002D62] hover:bg-[#001f44] text-white font-bold text-sm transition shadow-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isLoading ? (
            <>
              <CircularSpinner size={16} className="text-white" />
              <span>Connecting to ABA PayWay...</span>
            </>
          ) : (
            <>
              <span>Continue to ABA Secure Checkout</span>
              <ArrowRight size={16} />
            </>
          )}
        </button>
      </div>
    </div>
  );
}
