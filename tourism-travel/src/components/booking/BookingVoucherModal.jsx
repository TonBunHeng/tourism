import { createPortal } from 'react-dom';
import { X, Printer, QrCode, CheckCircle2, AlertCircle, Calendar, Clock, MapPin, User, Phone, Mail, ShieldCheck } from 'lucide-react';

export default function BookingVoucherModal({ booking, onClose }) {
  if (!booking) return null;

  const handlePrint = () => {
    window.print();
  };

  const isPaid = (booking.payment_status || '').toLowerCase() === 'paid';
  const qrToken = booking.qr_code_token || `AV-${booking.id}-${booking.booking_reference || 'PASS'}`;

  return createPortal(
    <div className="fixed inset-0 z-[9990] flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm animate-alert-backdrop">
      <div className="w-full max-w-2xl rounded-sm bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Modal Controls Header (Hidden on print) */}
        <div className="flex items-center justify-between px-6 py-3.5 border-b border-slate-100 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-800/50 print:hidden">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-[#002D62] dark:text-blue-400 uppercase tracking-wider">
              Official Digital Voucher & QR Pass
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-[#002D62] hover:bg-[#001f44] text-white text-xs font-bold transition shadow-xs cursor-pointer"
            >
              <Printer size={13} />
              <span>Print Voucher</span>
            </button>
            <button
              onClick={onClose}
              className="p-1 rounded-sm text-slate-400 hover:text-slate-700 dark:hover:text-white transition cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Printable Voucher Content */}
        <div className="p-6 sm:p-8 overflow-y-auto space-y-6 flex-1 text-slate-800 dark:text-zinc-200 print:p-0 print:m-0">
          {/* Certificate Header with AngkorVerse Stamp */}
          <div className="border-b-2 border-[#002D62] dark:border-blue-500 pb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="text-xl">🇰🇭</span>
                <span className="text-xs font-black uppercase tracking-widest text-[#002D62] dark:text-blue-400">
                  Angkor Verse • Hospitality Pass
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
                {booking.business?.name || 'Cambodia Tourism Experience'}
              </h2>
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-zinc-400">
                <MapPin size={13} className="text-[#002D62] dark:text-blue-400 shrink-0" />
                <span className="line-clamp-1">{booking.business?.address || 'Siem Reap / Cambodia'}</span>
              </div>
            </div>

            <div className="text-right sm:border-l sm:border-slate-200 dark:sm:border-zinc-800 sm:pl-6 space-y-1">
              <div className="text-[10px] uppercase font-bold text-slate-400">Booking Reference</div>
              <div className="font-mono text-base font-black text-[#002D62] dark:text-blue-400 tracking-wider">
                {booking.booking_reference}
              </div>
              <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider">
                {isPaid ? (
                  <span className="bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 px-2 py-0.5 rounded flex items-center gap-1">
                    <CheckCircle2 size={11} /> PAID IN FULL
                  </span>
                ) : (
                  <span className="bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 px-2 py-0.5 rounded flex items-center gap-1">
                    <AlertCircle size={11} /> AWAITING PAYMENT
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* QR Code and Check-in Section */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 p-4 rounded-sm bg-slate-50 dark:bg-zinc-800/60 border border-slate-200 dark:border-zinc-700/60">
            {/* Visual QR Code */}
            <div className="flex flex-col items-center justify-center p-3 bg-white dark:bg-zinc-900 rounded-sm border border-slate-200 dark:border-zinc-700 text-center space-y-2">
              <div className="w-32 h-32 bg-slate-950 text-white rounded-sm p-2 flex flex-col items-center justify-center relative">
                <QrCode size={90} className="text-white" />
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className="w-6 h-6 rounded-full bg-[#002D62] text-white flex items-center justify-center text-[8px] font-black border border-white">
                    AV
                  </div>
                </div>
              </div>
              <div className="font-mono text-[9px] text-slate-500 break-all select-all">
                {qrToken}
              </div>
              <div className="text-[10px] font-bold text-slate-600 dark:text-zinc-300">
                Scan for Check-in / Gate
              </div>
            </div>

            {/* Reservation Highlights */}
            <div className="sm:col-span-2 space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Lead Guest</span>
                  <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5 mt-0.5">
                    <User size={13} className="text-slate-400" />
                    <span>{booking.customer_name || 'Guest Explorer'}</span>
                  </div>
                </div>

                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Total Guests</span>
                  <div className="font-bold text-slate-900 dark:text-white mt-0.5">
                    {booking.number_of_guests || 1} Person{booking.number_of_guests > 1 ? 's' : ''}
                  </div>
                </div>

                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Contact Phone</span>
                  <div className="text-slate-700 dark:text-zinc-300 flex items-center gap-1.5 mt-0.5 font-medium">
                    <Phone size={13} className="text-slate-400" />
                    <span>{booking.customer_phone || 'N/A'}</span>
                  </div>
                </div>

                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Email</span>
                  <div className="text-slate-700 dark:text-zinc-300 flex items-center gap-1.5 mt-0.5 font-medium truncate">
                    <Mail size={13} className="text-slate-400 shrink-0" />
                    <span className="truncate">{booking.customer_email || 'N/A'}</span>
                  </div>
                </div>
              </div>

              {/* Service Timings */}
              <div className="pt-2 border-t border-slate-200 dark:border-zinc-700/60 grid grid-cols-2 gap-3">
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">
                    {booking.booking_type === 'hotel' ? 'Check-in Date' : 'Service Date'}
                  </span>
                  <div className="font-bold text-[#002D62] dark:text-blue-400 flex items-center gap-1.5 mt-0.5">
                    <Calendar size={13} />
                    <span>{booking.check_in_date || booking.booking_date}</span>
                  </div>
                </div>

                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">
                    {booking.booking_type === 'hotel' ? 'Check-out Date' : 'Reservation Time'}
                  </span>
                  <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5 mt-0.5">
                    <Clock size={13} className="text-slate-400" />
                    <span>{booking.check_out_date || booking.booking_time || '10:00 AM'}</span>
                  </div>
                </div>
              </div>

              {booking.pickup_location && (
                <div className="pt-2 border-t border-slate-200 dark:border-zinc-700/60">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Transfer Route</span>
                  <p className="text-xs text-slate-700 dark:text-zinc-300 font-medium">
                    <strong>Pickup:</strong> {booking.pickup_location} <br />
                    <strong>Drop-off:</strong> {booking.dropoff_location || 'Designated Destination'}
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Line Items Table */}
          <div className="space-y-2">
            <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
              Purchased Items & Service Breakdown
            </h4>
            <div className="border border-slate-200 dark:border-zinc-800 rounded-sm overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-zinc-800 text-[10px] font-bold text-slate-500 uppercase border-b border-slate-200 dark:border-zinc-800">
                  <tr>
                    <th className="px-3.5 py-2">Item Description</th>
                    <th className="px-3 py-2 text-center">Type</th>
                    <th className="px-3 py-2 text-center">Qty</th>
                    <th className="px-3.5 py-2 text-right">Price</th>
                    <th className="px-3.5 py-2 text-right">Subtotal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                  {booking.items && booking.items.length > 0 ? (
                    booking.items.map((item, idx) => (
                      <tr key={item.id || idx}>
                        <td className="px-3.5 py-2.5 font-bold text-slate-800 dark:text-zinc-200">
                          {item.item_name}
                        </td>
                        <td className="px-3 py-2.5 text-center text-[10px] uppercase font-semibold text-slate-500">
                          {item.item_type}
                        </td>
                        <td className="px-3 py-2.5 text-center font-bold">{item.quantity}</td>
                        <td className="px-3.5 py-2.5 text-right font-medium">${Number(item.unit_price).toFixed(2)}</td>
                        <td className="px-3.5 py-2.5 text-right font-black text-slate-900 dark:text-white">
                          ${Number(item.subtotal).toFixed(2)}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td className="px-3.5 py-2.5 font-bold text-slate-800 dark:text-zinc-200">
                        {booking.service?.name || `${booking.booking_type.toUpperCase()} Reservation`}
                      </td>
                      <td className="px-3 py-2.5 text-center text-[10px] uppercase font-semibold text-slate-500">
                        {booking.booking_type}
                      </td>
                      <td className="px-3 py-2.5 text-center font-bold">{booking.unit_count || booking.number_of_guests || 1}</td>
                      <td className="px-3.5 py-2.5 text-right font-medium">${Number(booking.total_price).toFixed(2)}</td>
                      <td className="px-3.5 py-2.5 text-right font-black text-slate-900 dark:text-white">
                        ${Number(booking.total_price).toFixed(2)}
                      </td>
                    </tr>
                  )}
                </tbody>
                <tfoot className="bg-slate-50 dark:bg-zinc-800/80 font-bold border-t border-slate-200 dark:border-zinc-800">
                  <tr>
                    <td colSpan={4} className="px-3.5 py-2.5 text-right text-slate-600 dark:text-zinc-400">Total Price:</td>
                    <td className="px-3.5 py-2.5 text-right font-black text-sm text-[#002D62] dark:text-blue-400">
                      ${Number(booking.total_price || 0).toFixed(2)} USD
                    </td>
                  </tr>
                  <tr>
                    <td colSpan={4} className="px-3.5 py-2 text-right text-slate-600 dark:text-zinc-400">Amount Paid:</td>
                    <td className="px-3.5 py-2 text-right font-black text-emerald-600 dark:text-emerald-400">
                      ${Number(booking.paid_amount || 0).toFixed(2)} USD
                    </td>
                  </tr>
                  {Number(booking.remaining_balance || 0) > 0 && (
                    <tr>
                      <td colSpan={4} className="px-3.5 py-2 text-right text-slate-600 dark:text-zinc-400">Balance Due at Venue:</td>
                      <td className="px-3.5 py-2 text-right font-black text-amber-600 dark:text-amber-400">
                        ${Number(booking.remaining_balance).toFixed(2)} USD
                      </td>
                    </tr>
                  )}
                </tfoot>
              </table>
            </div>
          </div>

          {/* Cancellation Policy and Check-in instructions */}
          <div className="p-3.5 rounded-sm bg-slate-50 dark:bg-zinc-800/60 border border-slate-200 dark:border-zinc-700/60 text-[11px] space-y-1.5 text-slate-600 dark:text-zinc-400">
            <div className="flex items-center gap-1.5 font-bold text-slate-900 dark:text-white">
              <ShieldCheck size={14} className="text-emerald-600" />
              <span>Standard Angkor Verse Hospitality Guarantee & Policies</span>
            </div>
            <p>
              <strong>Cancellation:</strong> Cancellations made &gt;48 hours prior to service date are eligible for a 100% refund. Cancellations made 24–48 hours prior are subject to a 50% cancellation fee. Cancellations made &lt;24 hours are non-refundable.
            </p>
            <p>
              <strong>Check-in Requirement:</strong> Present this digital pass or printed QR code upon arrival at the venue or to your assigned guide/driver.
            </p>
          </div>
        </div>

        {/* Modal Footer (Hidden on print) */}
        <div className="px-6 py-3 border-t border-slate-100 dark:border-zinc-800 bg-slate-50/50 dark:bg-zinc-800/40 flex items-center justify-end gap-2 print:hidden">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-sm text-xs font-semibold text-slate-600 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="px-4 py-2 rounded-sm bg-[#002D62] hover:bg-[#001f44] text-white text-xs font-bold transition shadow-xs cursor-pointer flex items-center gap-1.5"
          >
            <Printer size={13} />
            <span>Print / Save as PDF</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
