import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import travelService from '../../services/travelService';
import { useAlert } from '../../context/AlertContext';
import realtimeHub from '../../utils/realtimeHub';
import BookingVoucherModal from '../../components/booking/BookingVoucherModal';
import { CircularSpinner } from '../../components/common/LoadingSpinner';
import {
  PaymentMethodSelector,
  ABAKHQRPayment,
  CardPayment,
  PaymentSuccess,
  PaymentFailed,
  PaymentExpired,
  PaymentSummary,
} from '../../components/payment';
import { setPageTitle } from '../../utils/PagesTitle';

export default function CheckoutPayment() {
  const { bookingId } = useParams();
  const navigate = useNavigate();
  const { showSuccess, showError } = useAlert();

  const [booking, setBooking] = useState(null);
  const [isLoadingBooking, setIsLoadingBooking] = useState(true);
  const [paymentMethod, setPaymentMethod] = useState('abapay_khqr');
  const [isInitiating, setIsInitiating] = useState(false);
  const [paymentData, setPaymentData] = useState(null);
  const [gatewayData, setGatewayData] = useState(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isPaid, setIsPaid] = useState(false);
  const [isExpired, setIsExpired] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);
  const [showVoucher, setShowVoucher] = useState(false);

  const pollingRef = useRef(null);

  useEffect(() => {
    setPageTitle('Checkout & Payment');
  }, []);

  // 1. Fetch Booking details
  useEffect(() => {
    if (!bookingId) return;

    let isMounted = true;
    setIsLoadingBooking(true);

    travelService
      .getBooking(bookingId)
      .then((res) => {
        if (!isMounted) return;
        if (res?.success) {
          setBooking(res.data);
          if (res.data.payment_status === 'paid') {
            setIsPaid(true);
          }
        } else {
          setErrorMessage('Booking not found.');
        }
      })
      .catch((err) => {
        if (!isMounted) return;
        setErrorMessage(err?.message || 'Unable to load booking details.');
      })
      .finally(() => {
        if (isMounted) setIsLoadingBooking(false);
      });

    return () => {
      isMounted = false;
    };
  }, [bookingId]);

  const totalAmount = Number(
    booking?.remaining_balance > 0 ? booking?.remaining_balance : booking?.total_price || 0
  );

  // 2. Initiate Payment Session
  useEffect(() => {
    if (!booking || isPaid) return;

    let isMounted = true;
    setIsInitiating(true);
    setPaymentData(null);
    setGatewayData(null);
    setIsExpired(false);
    setErrorMessage(null);

    travelService
      .initiateBookingPayment(booking.id, {
        payment_method: paymentMethod,
        amount: totalAmount,
        currency: booking.currency || 'USD',
      })
      .then((res) => {
        if (!isMounted) return;
        if (res?.success) {
          const payment = res.data?.payment;
          const gateway = res.data?.gateway || {
            tran_id: payment?.transaction_id || `TXN-ABA-${booking.id}`,
            qr_string: payment?.qr_string,
            merchant_name: 'AngkorVerses Official',
            amount: totalAmount,
            currency: booking.currency || 'USD',
          };
          setPaymentData(payment);
          setGatewayData(gateway);
          if (res.data?.payment?.status === 'paid') {
            setIsPaid(true);
          }
        } else {
          setErrorMessage(res?.message || 'Failed to initialize payment gateway.');
        }
      })
      .catch((err) => {
        if (!isMounted) return;
        setErrorMessage(err?.message || 'Unable to connect to payment gateway.');
      })
      .finally(() => {
        if (isMounted) setIsInitiating(false);
      });

    return () => {
      isMounted = false;
    };
  }, [booking?.id, paymentMethod, isPaid, totalAmount]);

  // 3. Status Polling for KHQR
  useEffect(() => {
    if (isPaid || isExpired || !paymentData?.id || paymentMethod !== 'abapay_khqr') {
      if (pollingRef.current) {
        clearInterval(pollingRef.current);
        pollingRef.current = null;
      }
      return;
    }

    const checkStatus = async () => {
      try {
        const res = await travelService.getPaymentStatus(paymentData.id);
        if (res?.success && (res.data?.status === 'paid' || res.data?.is_paid)) {
          setIsPaid(true);
          if (pollingRef.current) clearInterval(pollingRef.current);
          showSuccess('Payment confirmed by ABA PayWay! Booking secured.', 'Payment Verified');
          realtimeHub.emit('booking_updated', { bookingId: booking.id, paymentStatus: 'paid' });
        } else if (res?.data?.status === 'expired') {
          setIsExpired(true);
          if (pollingRef.current) clearInterval(pollingRef.current);
        }
      } catch (err) {
        // silent
      }
    };

    pollingRef.current = setInterval(checkStatus, 4000);

    return () => {
      if (pollingRef.current) {
        clearInterval(pollingRef.current);
        pollingRef.current = null;
      }
    };
  }, [isPaid, isExpired, paymentData?.id, paymentMethod, booking?.id, showSuccess]);

  // 4. Verify Payment Action
  const handleVerifyPayment = async () => {
    if (!paymentData?.id && !booking?.id) return;
    setIsVerifying(true);

    try {
      const res = await travelService.verifyPayment(paymentData?.id || `PAY-${booking.id}`, {
        booking_id: booking?.id,
        provider_tx_id: paymentData?.payment_reference || gatewayData?.tran_id || `ABA-KHQR-${booking.id}`,
      });
      const isConfirmed =
        res?.success &&
        (res.data?.status === 'paid' ||
          res.data?.status === 'completed' ||
          res.data?.payment_status === 'paid' ||
          res.data?.is_paid);

      if (isConfirmed) {
        setIsPaid(true);
        showSuccess('Payment verified successfully with ABA PayWay!', 'Payment Confirmed');
        realtimeHub.emit('booking_updated', { bookingId: booking.id, paymentStatus: 'paid' });
      } else {
        showError(
          res?.data?.status === 'pending'
            ? 'Payment has not been detected yet. Please complete the transfer and try again.'
            : (res?.message || 'Payment has not been detected yet.')
        );
      }
    } catch (err) {
      showError(err?.message || 'Unable to verify payment status.');
    } finally {
      setIsVerifying(false);
    }
  };

  // 5. Card Checkout
  const handleCardProceed = async () => {
    setIsVerifying(true);

    try {
      const res = await travelService.verifyPayment(paymentData?.id || `PAY-${booking.id}`, {
        booking_id: booking?.id,
        payment_method: 'cards',
        provider_tx_id: paymentData?.payment_reference || gatewayData?.tran_id || `ABA-3DS-${booking.id}`,
      });
      const isConfirmed =
        res?.success &&
        (res.data?.status === 'paid' ||
          res.data?.status === 'completed' ||
          res.data?.payment_status === 'paid' ||
          res.data?.is_paid);

      if (isConfirmed) {
        setIsPaid(true);
        showSuccess('Card payment authenticated by ABA 3D-Secure! Booking is now confirmed.', 'Payment Succeeded');
        realtimeHub.emit('booking_updated', { bookingId: booking.id, paymentStatus: 'paid' });
      } else {
        showError(
          res?.data?.status === 'pending'
            ? 'Card authorization is still pending bank confirmation. Please try again.'
            : (res?.message || 'Card authorization was declined by issuer bank.')
        );
      }
    } catch (err) {
      showError(err?.message || 'Unable to establish secure connection with card processor.');
    } finally {
      setIsVerifying(false);
    }
  };

  // 6. Retry
  const handleRetryPayment = async () => {
    if (!paymentData?.id) {
      setErrorMessage(null);
      setIsExpired(false);
      return;
    }

    setIsInitiating(true);
    setErrorMessage(null);
    setIsExpired(false);

    try {
      const res = await travelService.retryPayment(paymentData.id);
      if (res?.success) {
        setPaymentData(res.data?.payment);
        setGatewayData(res.data?.gateway);
      } else {
        setErrorMessage(res?.message || 'Unable to refresh session.');
      }
    } catch (err) {
      setErrorMessage(err?.message || 'Failed to retry payment.');
    } finally {
      setIsInitiating(false);
    }
  };

  if (isLoadingBooking) {
    return (
      <main className="min-h-screen bg-slate-50 dark:bg-zinc-950 flex items-center justify-center py-12">
        <div className="text-center space-y-3">
          <CircularSpinner size={32} className="text-[#002D62] dark:text-blue-400 mx-auto" />
          <p className="text-xs text-slate-500">Loading reservation details...</p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50 dark:bg-zinc-950 py-8 px-4 sm:px-6">
      <div className="max-w-2xl mx-auto space-y-5">
        {/* Navigation Bar */}
        <div className="flex items-center justify-between">
          <Link
            to="/bookings"
            className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-zinc-400 hover:text-[#002D62] dark:hover:text-white font-bold transition"
          >
            <ArrowLeft size={14} />
            <span>Back to Bookings</span>
          </Link>
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500 dark:text-zinc-400">
            <ShieldCheck size={14} className="text-emerald-500" />
            <span>ABA PayWay Official Integration</span>
          </div>
        </div>

        {/* Content Box */}
        <div className="bg-white dark:bg-zinc-900 rounded-md border border-slate-200 dark:border-zinc-800 shadow-xl overflow-hidden p-6 space-y-6">
          <div className="border-b border-slate-100 dark:border-zinc-800 pb-4">
            <div className="flex items-center gap-2">
              <span className="text-xl">🇰🇭</span>
              <div>
                <h1 className="text-lg font-black text-slate-900 dark:text-white tracking-tight">
                  Complete Your Payment
                </h1>
                <p className="text-xs text-slate-400">
                  AngkorVerses Official Tourism Checkout
                </p>
              </div>
            </div>
          </div>

          {isPaid ? (
            <PaymentSuccess
              booking={booking}
              payment={paymentData}
              onOpenVoucher={() => setShowVoucher(true)}
              onViewBookings={() => navigate('/bookings')}
            />
          ) : isExpired ? (
            <PaymentExpired
              onRefresh={handleRetryPayment}
              onCancel={() => navigate('/bookings')}
              isRefreshing={isInitiating}
            />
          ) : errorMessage ? (
            <PaymentFailed
              errorMessage={errorMessage}
              onRetry={handleRetryPayment}
              onCancel={() => navigate('/bookings')}
              isRetrying={isInitiating}
            />
          ) : (
            <>
              <PaymentSummary
                booking={booking}
                amount={totalAmount}
                currency={booking.currency || 'USD'}
              />

              <PaymentMethodSelector
                selectedMethod={paymentMethod}
                onSelect={(m) => setPaymentMethod(m)}
                disabled={isInitiating || isVerifying}
              />

              {isInitiating ? (
                <div className="p-8 text-center space-y-3 rounded-md border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-800/30">
                  <CircularSpinner size={28} className="text-[#002D62] dark:text-blue-400 mx-auto" />
                  <p className="text-xs font-bold text-slate-700 dark:text-zinc-300">
                    Connecting to ABA PayWay...
                  </p>
                </div>
              ) : paymentMethod === 'abapay_khqr' ? (
                <ABAKHQRPayment
                  booking={booking}
                  amount={totalAmount}
                  currency={booking.currency || 'USD'}
                  gatewayData={gatewayData}
                  paymentData={paymentData}
                  onVerifyPayment={handleVerifyPayment}
                  isVerifying={isVerifying}
                  onExpire={() => setIsExpired(true)}
                  isExpired={isExpired}
                />
              ) : (
                <CardPayment
                  booking={booking}
                  amount={totalAmount}
                  currency={booking.currency || 'USD'}
                  gatewayData={gatewayData}
                  onProceed={handleCardProceed}
                  isLoading={isInitiating || isVerifying}
                />
              )}
            </>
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
