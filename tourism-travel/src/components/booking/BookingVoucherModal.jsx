import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Printer, CheckCircle2, AlertCircle, Calendar, Clock, MapPin, User, Phone, Mail, ShieldCheck, X } from 'lucide-react';
import QRCode from 'qrcode';
import { CircularSpinner } from '../common/LoadingSpinner';

export default function BookingVoucherModal({ booking, onClose }) {
  const [voucherQrUrl, setVoucherQrUrl] = useState('');

  const isPaid = (booking?.payment_status || '').toLowerCase() === 'paid';
  const bookingRef = booking?.booking_reference || booking?.booking_code || booking?.reference_number || (booking ? `BK-${booking.id}` : '');
  const qrToken = booking?.qr_code_token || booking?.qr_code || (booking ? `AV-${booking.id}-${bookingRef}` : '');

  // Generate real, high-resolution scannable QR code PNG
  useEffect(() => {
    if (!booking || !qrToken) return;
    let isCancelled = false;
    QRCode.toDataURL(qrToken, {
      width: 280,
      margin: 1,
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
      errorCorrectionLevel: 'H',
    })
      .then((url) => {
        if (!isCancelled) {
          setVoucherQrUrl(url);
        }
      })
      .catch((err) => {
        console.error('Failed to generate real voucher QR code:', err);
      });

    return () => {
      isCancelled = true;
    };
  }, [booking, qrToken]);

  if (!booking) return null;

  const handlePrint = () => {
    window.print();
  };

  const businessName = booking.business?.name || booking.business_name || booking.service?.business?.name || 'Cambodia Tourism Experience';
  const businessAddress = booking.business?.address || booking.business_address || booking.address || 'Siem Reap / Cambodia';
  const customerName = booking.customer_name || booking.guest_name || booking.user?.name || 'Guest Explorer';
  const guestsCount = booking.guests_count || booking.number_of_guests || 1;
  const contactPhone = booking.customer_phone || booking.guest_phone || booking.user?.phone || 'N/A';
  const contactEmail = booking.customer_email || booking.guest_email || booking.user?.email || 'N/A';
  const serviceDate = booking.check_in_date || booking.booking_date || booking.service_date || 'N/A';
  const serviceTime = booking.check_out_date || booking.booking_time || booking.service_time || '10:00 AM';
  const serviceName = booking.service_name || booking.service?.name || booking.items?.[0]?.item_name || booking.tour_title || booking.tour?.title || booking.place_name || booking.place?.name || booking.business_name || (booking.booking_type ? `${String(booking.booking_type).toUpperCase()} Reservation` : 'Experience Reservation');
  const invoice = booking.invoices?.[0] || null;
  const payment = booking.payments?.[0] || null;
  const totalPrice = Number(booking.total_price || booking.total_amount || 0);
  const paidAmount = Number(booking.paid_amount || (isPaid ? totalPrice : 0));
  const remainingBalance = Number(booking.remaining_balance || (isPaid ? 0 : Math.max(0, totalPrice - paidAmount)));

  return createPortal(
    <div className="fixed inset-0 z-[9995] flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm animate-alert-backdrop printable-voucher-backdrop">
      <div className="w-full max-w-2xl rounded-md bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col printable-voucher-card">
        {/* Modal Controls Header (Hidden on print) */}
        <div className="flex items-center justify-between px-6 py-3.5 border-b border-slate-100 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-800/50 print:hidden">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-[#002D62] dark:text-blue-400 uppercase tracking-wider">
              {invoice ? `Official Tax Invoice & Voucher (${invoice.invoice_number})` : 'Official Digital Invoice & QR Pass'}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#002D62] hover:bg-[#001f44] text-white text-xs font-bold transition shadow-xs cursor-pointer"
            >
              <Printer size={13} />
              <span>Print Voucher</span>
            </button>
          </div>
        </div>

        {/* Printable Voucher Content */}
        <div id="printable-voucher" className="p-6 sm:p-8 overflow-y-auto space-y-6 flex-1 text-slate-800 dark:text-zinc-200 print:p-0 print:m-0 print:overflow-visible">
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
                {businessName}
              </h2>
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-zinc-400">
                <MapPin size={13} className="text-[#002D62] dark:text-blue-400 shrink-0" />
                <span className="line-clamp-1">{businessAddress}</span>
              </div>
            </div>

            <div className="text-right sm:border-l sm:border-slate-200 dark:sm:border-zinc-800 sm:pl-6 space-y-1">
              <div className="text-[10px] uppercase font-bold text-slate-400">
                {invoice ? 'Invoice / Booking Ref' : 'Booking Reference'}
              </div>
              {invoice?.invoice_number && (
                <div className="font-mono text-xs font-bold text-slate-700 dark:text-zinc-300">
                  {invoice.invoice_number}
                </div>
              )}
              <div className="font-mono text-base font-black text-[#002D62] dark:text-blue-400 tracking-wider">
                {bookingRef}
              </div>
              <div className="inline-flex items-center gap-1.5 flex-wrap justify-end text-[10px] font-black uppercase tracking-wider">
                {isPaid ? (
                  <span className="bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 px-2 py-0.5 rounded flex items-center gap-1">
                    <CheckCircle2 size={11} /> PAID IN FULL
                  </span>
                ) : (
                  <span className="bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 px-2 py-0.5 rounded flex items-center gap-1">
                    <AlertCircle size={11} /> AWAITING PAYMENT
                  </span>
                )}
                {booking.qr_scanned_at && (
                  <span className="bg-blue-100 dark:bg-blue-950/60 text-[#002D62] dark:text-blue-400 px-2 py-0.5 rounded flex items-center gap-1">
                    <CheckCircle2 size={11} /> CHECKED IN
                  </span>
                )}
              </div>
              {payment?.payment_method && (
                <div className="text-[10px] text-slate-500 dark:text-zinc-400">
                  Method: <span className="font-semibold uppercase">{payment.payment_method}</span>
                </div>
              )}
            </div>
          </div>

          {/* QR Code and Check-in Section */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 p-4 rounded-md bg-slate-50 dark:bg-zinc-800/60 border border-slate-200 dark:border-zinc-700/60">
            {/* Visual Real QR Code */}
            <div className="flex flex-col items-center justify-center p-3 bg-white dark:bg-zinc-900 rounded-md border border-slate-200 dark:border-zinc-700 text-center space-y-2">
              <div className="w-36 h-36 bg-white p-2 rounded-md border-2 border-slate-900 dark:border-zinc-600 flex items-center justify-center relative shadow-sm overflow-hidden">
                {voucherQrUrl ? (
                  <img
                    src={voucherQrUrl}
                    alt={`Pass QR Code ${qrToken}`}
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center space-y-2 text-slate-400">
                    <CircularSpinner size={28} className="text-[#002D62] dark:text-blue-400" />
                    <span className="text-[10px]">Generating QR...</span>
                  </div>
                )}
                {voucherQrUrl && (
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                    <div className="w-7 h-7 rounded-full bg-[#002D62] text-white flex items-center justify-center text-[8px] font-black border-2 border-white shadow-md">
                      AV
                    </div>
                  </div>
                )}
              </div>
              <div className="font-mono text-[9px] font-bold text-slate-600 dark:text-zinc-300 break-all select-all">
                {qrToken}
              </div>
              <div className="text-[10px] font-bold text-slate-500 dark:text-zinc-400">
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
                    <span>{customerName}</span>
                  </div>
                </div>

                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Total Guests</span>
                  <div className="font-bold text-slate-900 dark:text-white mt-0.5">
                    {guestsCount} Person{guestsCount > 1 ? 's' : ''}
                  </div>
                </div>

                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Contact Phone</span>
                  <div className="text-slate-700 dark:text-zinc-300 flex items-center gap-1.5 mt-0.5 font-medium">
                    <Phone size={13} className="text-slate-400" />
                    <span>{contactPhone}</span>
                  </div>
                </div>

                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Email</span>
                  <div className="text-slate-700 dark:text-zinc-300 flex items-center gap-1.5 mt-0.5 font-medium truncate">
                    <Mail size={13} className="text-slate-400 shrink-0" />
                    <span className="truncate">{contactEmail}</span>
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
                    <span>{serviceDate}</span>
                  </div>
                </div>

                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">
                    {booking.booking_type === 'hotel' ? 'Check-out Date' : 'Reservation Time'}
                  </span>
                  <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5 mt-0.5">
                    <Clock size={13} className="text-slate-400" />
                    <span>{serviceTime}</span>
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
            <div className="border border-slate-200 dark:border-zinc-800 rounded-md overflow-hidden">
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
                        {serviceName}
                      </td>
                      <td className="px-3 py-2.5 text-center text-[10px] uppercase font-semibold text-slate-500">
                        {booking.booking_type || 'Tour'}
                      </td>
                      <td className="px-3 py-2.5 text-center font-bold">{booking.unit_count || guestsCount}</td>
                      <td className="px-3.5 py-2.5 text-right font-medium">${totalPrice.toFixed(2)}</td>
                      <td className="px-3.5 py-2.5 text-right font-black text-slate-900 dark:text-white">
                        ${totalPrice.toFixed(2)}
                      </td>
                    </tr>
                  )}
                </tbody>
                <tfoot className="bg-slate-50 dark:bg-zinc-800/80 font-bold border-t border-slate-200 dark:border-zinc-800">
                  <tr>
                    <td colSpan={4} className="px-3.5 py-2.5 text-right text-slate-600 dark:text-zinc-400">Total Price:</td>
                    <td className="px-3.5 py-2.5 text-right font-black text-sm text-[#002D62] dark:text-blue-400">
                      ${totalPrice.toFixed(2)} USD
                    </td>
                  </tr>
                  <tr>
                    <td colSpan={4} className="px-3.5 py-2 text-right text-slate-600 dark:text-zinc-400">Amount Paid:</td>
                    <td className="px-3.5 py-2 text-right font-black text-emerald-600 dark:text-emerald-400">
                      ${paidAmount.toFixed(2)} USD
                    </td>
                  </tr>
                  {remainingBalance > 0 && (
                    <tr>
                      <td colSpan={4} className="px-3.5 py-2 text-right text-slate-600 dark:text-zinc-400">Balance Due at Venue:</td>
                      <td className="px-3.5 py-2 text-right font-black text-amber-600 dark:text-amber-400">
                        ${remainingBalance.toFixed(2)} USD
                      </td>
                    </tr>
                  )}
                </tfoot>
              </table>
            </div>
          </div>

          {/* Cancellation Policy and Check-in instructions */}
          <div className="p-3.5 rounded-md bg-slate-50 dark:bg-zinc-800/60 border border-slate-200 dark:border-zinc-700/60 text-[11px] space-y-1.5 text-slate-600 dark:text-zinc-400">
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
            className="px-4 py-2 rounded-md border border-slate-300 dark:border-zinc-600 bg-white dark:bg-zinc-800 hover:bg-slate-50 dark:hover:bg-zinc-700 text-xs font-semibold text-slate-700 dark:text-zinc-200 transition cursor-pointer shadow-2xs"
          >
            Close
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="px-4 py-2 rounded-md bg-[#002D62] hover:bg-[#001f44] text-white text-xs font-bold transition shadow-xs cursor-pointer flex items-center gap-1.5"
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
