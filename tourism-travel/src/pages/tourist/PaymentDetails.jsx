import { useState, useEffect, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, Printer, ShieldCheck, Receipt, QrCode, CreditCard } from 'lucide-react';
import travelService from '../../services/travelService';
import PaymentStatus from '../../components/payment/PaymentStatus';
import BookingVoucherModal from '../../components/booking/BookingVoucherModal';
import { CircularSpinner } from '../../components/common/LoadingSpinner';
import { setPageTitle } from '../../utils/PagesTitle';
import useRealtimeSync from '../../hooks/useRealtimeSync';

export default function PaymentDetails() {
  const { id } = useParams();
  const [payment, setPayment] = useState(null);
  const [booking, setBooking] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showVoucher, setShowVoucher] = useState(false);

  useEffect(() => {
    setPageTitle('Payment Receipt');
  }, []);

  const loadPaymentDetails = useCallback((isSilent = false) => {
    if (!id) return;
    if (!isSilent) setIsLoading(true);

    travelService
      .getPayment(id)
      .then((res) => {
        if (res?.success) {
          setPayment(res.data?.payment);
          setBooking(res.data?.booking);
        } else if (!isSilent) {
          setError(res?.message || 'Payment not found.');
        }
      })
      .catch((err) => {
        if (!isSilent) setError(err?.message || 'Unable to retrieve payment receipt.');
      })
      .finally(() => {
        if (!isSilent) setIsLoading(false);
      });
  }, [id]);

  useEffect(() => {
    loadPaymentDetails(false);
  }, [loadPaymentDetails]);

  useRealtimeSync(
    () => loadPaymentDetails(true),
    12000,
    ['payment_updated', 'refund_updated', 'booking_updated']
  );

  if (isLoading) {
    return (
      <main className="min-h-screen bg-slate-50 dark:bg-zinc-950 flex items-center justify-center py-12">
        <div className="text-center space-y-3">
          <CircularSpinner size={32} className="text-[#002D62] dark:text-blue-400 mx-auto" />
          <p className="text-xs text-slate-500">Loading payment receipt...</p>
        </div>
      </main>
    );
  }

  if (error || !payment) {
    return (
      <main className="min-h-screen bg-slate-50 dark:bg-zinc-950 flex items-center justify-center py-12 px-4">
        <div className="max-w-md w-full p-6 rounded-md bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-center space-y-4">
          <Receipt size={36} className="mx-auto text-slate-400" />
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Receipt Not Found</h2>
          <p className="text-xs text-slate-500">{error || 'The requested transaction could not be located.'}</p>
          <Link
            to="/bookings"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#002D62] text-white font-bold text-xs"
          >
            <ArrowLeft size={13} />
            <span>Back to Bookings</span>
          </Link>
        </div>
      </main>
    );
  }

  const isKhqr = payment.payment_method === 'abapay_khqr' || payment.payment_method === 'khqr';
  const totalAmount = Number(payment.amount || 0).toFixed(2);
  const amountKhr = Math.round(Number(payment.amount || 0) * 4100).toLocaleString();

  return (
    <main className="min-h-screen bg-slate-50 dark:bg-zinc-950 py-10 px-4 sm:px-6">
      <div className="max-w-xl mx-auto space-y-5">
        <div className="flex items-center justify-between">
          <Link
            to="/bookings"
            className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-[#002D62] font-bold transition"
          >
            <ArrowLeft size={13} />
            <span>Back to Bookings</span>
          </Link>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-slate-700 dark:text-zinc-300 font-bold text-xs hover:bg-slate-50 print:hidden cursor-pointer"
          >
            <Printer size={13} />
            <span>Print Receipt</span>
          </button>
        </div>

        {/* Official Receipt Card */}
        <div className="bg-white dark:bg-zinc-900 rounded-md border border-slate-200 dark:border-zinc-800 shadow-xl overflow-hidden p-6 sm:p-8 space-y-6">
          {/* Header */}
          <div className="border-b border-slate-200 dark:border-zinc-800 pb-5 flex items-start justify-between">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="text-lg">🇰🇭</span>
                <span className="text-xs font-black uppercase tracking-wider text-[#002D62] dark:text-blue-400">
                  AngkorVerses Payment Receipt
                </span>
              </div>
              <h1 className="text-lg font-black text-slate-900 dark:text-white">
                Official Transaction Summary
              </h1>
            </div>

            <PaymentStatus status={payment.status} />
          </div>

          {/* Details Grid */}
          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-zinc-800/60">
              <span className="text-slate-500 dark:text-zinc-400">Payment Reference</span>
              <span className="font-mono font-bold text-slate-900 dark:text-white">
                {payment.payment_reference}
              </span>
            </div>

            <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-zinc-800/60">
              <span className="text-slate-500 dark:text-zinc-400">Booking Reference</span>
              <span className="font-mono font-bold text-[#002D62] dark:text-blue-400">
                #{booking?.booking_reference || payment.booking_id}
              </span>
            </div>

            <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-zinc-800/60">
              <span className="text-slate-500 dark:text-zinc-400">Payment Method</span>
              <span className="inline-flex items-center gap-1 font-bold text-slate-800 dark:text-zinc-200">
                {isKhqr ? <QrCode size={13} className="text-red-600" /> : <CreditCard size={13} className="text-blue-600" />}
                <span>{isKhqr ? 'ABA KHQR' : 'Credit / Debit Card'}</span>
              </span>
            </div>

            <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-zinc-800/60">
              <span className="text-slate-500 dark:text-zinc-400">Date & Timestamp</span>
              <span className="font-medium text-slate-800 dark:text-zinc-200">
                {payment.paid_at || payment.created_at || 'N/A'}
              </span>
            </div>

            <div className="pt-2 flex items-center justify-between">
              <span className="text-sm font-black text-slate-900 dark:text-white">
                Total Paid Amount
              </span>
              <div className="text-right">
                <span className="text-lg font-black text-[#002D62] dark:text-blue-400">
                  ${totalAmount} {payment.currency || 'USD'}
                </span>
                <div className="text-[10px] text-slate-400 font-mono">
                  ≈ {amountKhr} KHR
                </div>
              </div>
            </div>
          </div>

          {/* Destination Pass Link */}
          {booking && (
            <div className="pt-4 border-t border-slate-200 dark:border-zinc-800 flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs text-slate-500">
                <ShieldCheck size={14} className="text-emerald-500" />
                <span>Verified by ABA PayWay Gateway</span>
              </div>

              <button
                type="button"
                onClick={() => setShowVoucher(true)}
                className="px-4 py-2 rounded-md bg-[#002D62] hover:bg-[#001f44] text-white font-bold text-xs transition shadow-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Printer size={13} />
                <span>View Digital Voucher</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {showVoucher && booking && (
        <BookingVoucherModal
          booking={{
            ...booking,
            payment_status: 'paid',
            status: 'confirmed',
          }}
          onClose={() => setShowVoucher(false)}
        />
      )}
    </main>
  );
}
