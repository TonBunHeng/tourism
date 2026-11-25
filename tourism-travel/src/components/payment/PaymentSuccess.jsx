import { CheckCircle2, Printer, ArrowRight, ShieldCheck, QrCode } from 'lucide-react';

export default function PaymentSuccess({
  booking,
  payment,
  onOpenVoucher,
  onViewBookings,
}) {
  const formattedAmount = Number(payment?.amount || booking?.total_price || 0).toFixed(2);
  const currency = payment?.currency || booking?.currency || 'USD';

  return (
    <div className="p-6 rounded-md bg-white dark:bg-zinc-900 border border-emerald-200 dark:border-emerald-900/60 text-center space-y-5 animate-fade-in">
      {/* Success Badge */}
      <div className="mx-auto w-16 h-16 rounded-full bg-emerald-100 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shadow-inner">
        <CheckCircle2 size={36} />
      </div>

      <div className="space-y-1">
        <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400 text-[11px] font-black uppercase tracking-wider">
          <ShieldCheck size={12} />
          <span>Verified by ABA PayWay</span>
        </div>
        <h3 className="text-xl font-black text-slate-900 dark:text-white tracking-tight">
          Payment Successfully Confirmed!
        </h3>
        <p className="text-xs text-slate-500 dark:text-zinc-400 max-w-sm mx-auto">
          Your payment of <strong>${formattedAmount} {currency}</strong> for booking #<strong>{booking?.booking_reference}</strong> has been confirmed by the gateway.
        </p>
      </div>

      {/* Confirmation Card */}
      <div className="p-4 rounded-md bg-slate-50 dark:bg-zinc-800/60 border border-slate-200 dark:border-zinc-700/80 text-left text-xs space-y-2 max-w-md mx-auto">
        <div className="flex items-center justify-between">
          <span className="text-slate-500 dark:text-zinc-400">Payment Reference</span>
          <span className="font-mono font-bold text-slate-900 dark:text-white">
            {payment?.payment_reference || 'N/A'}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-500 dark:text-zinc-400">Booking Status</span>
          <span className="font-bold text-emerald-600 dark:text-emerald-400 uppercase">
            CONFIRMED
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-500 dark:text-zinc-400">Destination Check-in QR</span>
          <span className="font-bold text-[#002D62] dark:text-blue-400 flex items-center gap-1">
            <QrCode size={13} />
            <span>Digital Pass Active</span>
          </span>
        </div>
      </div>

      {/* Primary Actions */}
      <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
        {onOpenVoucher && (
          <button
            type="button"
            onClick={onOpenVoucher}
            className="w-full sm:w-auto px-5 py-2.5 rounded-md bg-[#002D62] hover:bg-[#001f44] text-white font-bold text-xs transition shadow-xs flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Printer size={14} />
            <span>View & Print Official Voucher</span>
          </button>
        )}

        {onViewBookings && (
          <button
            type="button"
            onClick={onViewBookings}
            className="w-full sm:w-auto px-5 py-2.5 rounded-md border border-slate-200 dark:border-zinc-700 text-slate-700 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800 font-bold text-xs transition flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <span>My Bookings</span>
            <ArrowRight size={14} />
          </button>
        )}
      </div>
    </div>
  );
}
