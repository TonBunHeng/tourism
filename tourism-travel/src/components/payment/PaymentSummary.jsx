import { Calendar, User, Building, MapPin, Receipt, ShieldCheck } from 'lucide-react';

export default function PaymentSummary({ booking, amount, currency = 'USD' }) {
  if (!booking) return null;

  const totalAmount = Number(amount || booking.remaining_balance || booking.total_price || 0);
  const formattedTotal = totalAmount.toFixed(2);
  const totalKhr = Math.round(totalAmount * 4100).toLocaleString();

  return (
    <div className="rounded-md bg-slate-50 dark:bg-zinc-800/40 border border-slate-200 dark:border-zinc-800 p-4 space-y-3">
      <div className="flex items-center justify-between border-b border-slate-200/80 dark:border-zinc-800 pb-2.5">
        <div className="flex items-center gap-2">
          <Receipt size={14} className="text-[#002D62] dark:text-blue-400" />
          <span className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-zinc-200">
            Booking Summary
          </span>
        </div>
        <span className="font-mono text-xs font-bold text-slate-500 dark:text-zinc-400">
          #{booking.booking_reference}
        </span>
      </div>

      <div className="space-y-2 text-xs">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-slate-500 dark:text-zinc-400">
            <Building size={13} />
            <span>Experience / Destination</span>
          </div>
          <span className="font-bold text-slate-900 dark:text-white truncate max-w-[220px]">
            {booking.service_name || booking.items?.[0]?.item_name || booking.business?.name || 'Cambodia Tourism Destination'}
          </span>
        </div>

        {booking.booking_date && (
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-slate-500 dark:text-zinc-400">
              <Calendar size={13} />
              <span>Reserved Date</span>
            </div>
            <span className="font-semibold text-slate-800 dark:text-zinc-200">
              {booking.booking_date} {booking.booking_time ? `at ${booking.booking_time}` : ''}
            </span>
          </div>
        )}

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-slate-500 dark:text-zinc-400">
            <User size={13} />
            <span>Guests</span>
          </div>
          <span className="font-semibold text-slate-800 dark:text-zinc-200">
            {booking.number_of_guests || 1} Person{booking.number_of_guests > 1 ? 's' : ''}
          </span>
        </div>
      </div>

      {/* Payable Highlight */}
      <div className="pt-2.5 border-t border-slate-200/80 dark:border-zinc-800 flex items-center justify-between">
        <div>
          <span className="text-xs font-black text-slate-900 dark:text-white block">
            Total Payable Amount
          </span>
          <span className="text-[10px] text-slate-400">
            Inclusive of national tourism taxes
          </span>
        </div>

        <div className="text-right">
          <div className="text-base font-black text-[#002D62] dark:text-blue-400">
            ${formattedTotal} {currency}
          </div>
          <div className="text-[10px] font-mono text-slate-500 dark:text-zinc-400">
            ≈ {totalKhr} KHR
          </div>
        </div>
      </div>
    </div>
  );
}
