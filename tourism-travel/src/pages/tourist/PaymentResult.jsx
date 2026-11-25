import { useState, useEffect } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import travelService from '../../services/travelService';
import { PaymentSuccess, PaymentFailed } from '../../components/payment';
import BookingVoucherModal from '../../components/booking/BookingVoucherModal';
import { CircularSpinner } from '../../components/common/LoadingSpinner';
import { setPageTitle } from '../../utils/PagesTitle';

export default function PaymentResult() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const bookingId = searchParams.get('booking_id');
  const tranId = searchParams.get('tran_id') || searchParams.get('reference');
  const paymentId = searchParams.get('payment_id');
  const lookupId = paymentId || tranId;

  const [isLoading, setIsLoading] = useState(true);
  const [isSuccess, setIsSuccess] = useState(false);
  const [booking, setBooking] = useState(null);
  const [payment, setPayment] = useState(null);
  const [errorMessage, setErrorMessage] = useState(null);
  const [showVoucher, setShowVoucher] = useState(false);

  useEffect(() => {
    setPageTitle('Payment Result');
  }, []);

  useEffect(() => {
    let isMounted = true;
    setIsLoading(true);

    if (!lookupId && !bookingId) {
      setIsLoading(false);
      setErrorMessage('Missing transaction reference parameters in callback URL.');
      return;
    }

    const checkVerification = async () => {
      try {
        let paymentRecord = null;
        let bookingRecord = null;

        if (lookupId) {
          // Verify with official ABA gateway
          const res = await travelService.getPaymentStatus(lookupId);
          if (res?.success && (res.data?.status === 'paid' || res.data?.is_paid)) {
            paymentRecord = res.data;
            bookingRecord = res.data?.booking;
            setIsSuccess(true);
          } else if (res?.data?.status === 'failed' || res?.data?.status === 'cancelled') {
            setIsSuccess(false);
            setErrorMessage('Your card payment was declined or cancelled at checkout.');
          } else {
            setIsSuccess(false);
            setErrorMessage('Payment verification is pending or awaiting bank settlement.');
          }
        }

        if (bookingId && !bookingRecord) {
          const bRes = await travelService.getBooking(bookingId);
          if (bRes?.success) {
            bookingRecord = bRes.data;
            if (bookingRecord.payment_status === 'paid') {
              setIsSuccess(true);
            }
          }
        }

        if (isMounted) {
          setPayment(paymentRecord);
          setBooking(bookingRecord);
        }
      } catch (err) {
        if (isMounted) {
          setErrorMessage(err?.message || 'Unable to confirm payment status with banking gateway.');
        }
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    checkVerification();

    return () => {
      isMounted = false;
    };
  }, [lookupId, bookingId]);

  return (
    <main className="min-h-screen bg-slate-50 dark:bg-zinc-950 py-12 px-4 sm:px-6 flex items-center justify-center">
      <div className="w-full max-w-lg">
        {isLoading ? (
          <div className="p-8 rounded-md bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-center space-y-4 shadow-md">
            <CircularSpinner size={40} className="text-[#002D62] dark:text-blue-400 mx-auto" />
            <h3 className="text-base font-black text-slate-900 dark:text-white">
              Verifying Payment with ABA PayWay...
            </h3>
            <p className="text-xs text-slate-500">
              Confirming transaction authenticity with the official banking gateway.
            </p>
          </div>
        ) : isSuccess ? (
          <PaymentSuccess
            booking={booking}
            payment={payment}
            onOpenVoucher={() => setShowVoucher(true)}
            onViewBookings={() => navigate('/bookings')}
          />
        ) : (
          <PaymentFailed
            errorMessage={errorMessage || 'Transaction could not be verified.'}
            onRetry={() => {
              if (bookingId) {
                navigate(`/checkout/${bookingId}`);
              } else {
                navigate('/bookings');
              }
            }}
            onCancel={() => navigate('/bookings')}
          />
        )}

        <div className="mt-4 text-center">
          <Link
            to="/bookings"
            className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-zinc-400 hover:text-[#002D62] dark:hover:text-white font-bold transition"
          >
            <ArrowLeft size={13} />
            <span>Return to My Bookings</span>
          </Link>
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
