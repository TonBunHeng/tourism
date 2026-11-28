import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X, ShieldCheck } from 'lucide-react';
import travelService from '../../services/travelService';
import { useAlert } from '../../context/AlertContext';
import realtimeHub from '../../utils/realtimeHub';
import BookingVoucherModal from './BookingVoucherModal';
import { CircularSpinner } from '../common/LoadingSpinner';
import {
  PaymentMethodSelector,
  ABAKHQRPayment,
  CardPayment,
  PaymentSuccess,
  PaymentFailed,
  PaymentExpired,
  PaymentSummary,
} from '../payment';

export default function CheckoutModal({ isOpen = true, onClose, booking, onPaymentSuccess }) {
  const { showSuccess, showError } = useAlert();

  // Selected payment method: strictly 'abapay_khqr' or 'cards'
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

  const totalAmount = Number(
    booking?.remaining_balance > 0 ? booking?.remaining_balance : booking?.total_price || 0
  );

  // 1. Initiate official payment with backend when method changes or modal opens
  useEffect(() => {
    if (!isOpen || !booking || isPaid) return;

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
        setErrorMessage(err?.message || 'Unable to establish connection with payment gateway.');
      })
      .finally(() => {
        if (isMounted) setIsInitiating(false);
      });

    return () => {
      isMounted = false;
    };
  }, [isOpen, booking?.id, paymentMethod, isPaid, totalAmount]);

  // 2. Automated status verification polling for KHQR payment
  useEffect(() => {
    if (!isOpen || isPaid || isExpired || !paymentData?.id || paymentMethod !== 'abapay_khqr') {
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
          showSuccess('Payment confirmed by ABA PayWay! Your booking is secured.', 'Payment Verified');
          realtimeHub.emit('booking_updated', { bookingId: booking.id, paymentStatus: 'paid' });
          if (onPaymentSuccess) {
            onPaymentSuccess(res.data);
          }
        } else if (res?.data?.status === 'expired') {
          setIsExpired(true);
          if (pollingRef.current) clearInterval(pollingRef.current);
        } else if (res?.data?.status === 'failed') {
          setErrorMessage('Payment was declined or cancelled at the bank.');
          if (pollingRef.current) clearInterval(pollingRef.current);
        }
      } catch (err) {
        // Silent poll error handling to prevent UI disruption
      }
    };

    pollingRef.current = setInterval(checkStatus, 4000);

    return () => {
      if (pollingRef.current) {
        clearInterval(pollingRef.current);
        pollingRef.current = null;
      }
    };
  }, [isOpen, isPaid, isExpired, paymentData?.id, paymentMethod, booking?.id, onPaymentSuccess, showSuccess]);

  // 3. Manual status verification action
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
        showSuccess('Payment confirmed by ABA PayWay! Booking is now confirmed.', 'Payment Succeeded');
        realtimeHub.emit('booking_updated', { bookingId: booking.id, paymentStatus: 'paid' });
        if (onPaymentSuccess) {
          onPaymentSuccess(res.data);
        }
      } else if (res?.data?.status === 'expired') {
        setIsExpired(true);
      } else {
        showError(
          res?.data?.status === 'pending'
            ? 'Payment has not been detected yet. Please complete the transfer in your banking app and try again.'
            : (res?.message || 'Payment has not been detected yet. Please ensure you confirmed the transfer in your banking app.')
        );
      }
    } catch (err) {
      showError(err?.message || 'Unable to confirm payment status with bank gateway.');
    } finally {
      setIsVerifying(false);
    }
  };

  // 4. Card Checkout Action: Secure 3D-Secure 2.0 authorization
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
        if (onPaymentSuccess) {
          onPaymentSuccess(res.data);
        }
      } else if (res?.data?.status === 'expired') {
        setIsExpired(true);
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

  // 5. Retry Payment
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
        setErrorMessage(res?.message || 'Unable to refresh payment session.');
      }
    } catch (err) {
      setErrorMessage(err?.message || 'Failed to retry payment.');
    } finally {
      setIsInitiating(false);
    }
  };

  if (!isOpen || !booking) return null;

  return (
    <>
      {createPortal(
        <div className="fixed inset-0 z-[9990] flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs animate-alert-backdrop">
          <div className="w-full max-w-xl rounded-md bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 shadow-2xl overflow-hidden max-h-[94vh] flex flex-col">
            {/* Modal Header */}
            <div className="flex items-center justify-between px-6 py-3.5 border-b border-slate-100 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-800/40">
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-full bg-[#002D62] text-white flex items-center justify-center font-bold text-[10px]">
                  🇰🇭
                </div>
                <div>
                  <span className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-zinc-200 block">
                    Official ABA PayWay Checkout
                  </span>
                  <span className="text-[10px] text-slate-400 block -mt-0.5">
                    AngkorVerses National Tourism Platform
                  </span>
                </div>
              </div>

              {!isExpired && !errorMessage && (
                <button
                  onClick={onClose}
                  className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-white transition cursor-pointer"
                  aria-label="Close"
                >
                  <X size={18} />
                </button>
              )}
            </div>

            {/* Modal Body */}
            <div className="p-5 sm:p-6 overflow-y-auto space-y-5 flex-1 text-slate-800 dark:text-zinc-200">
              {isPaid ? (
                <PaymentSuccess
                  booking={booking}
                  payment={paymentData}
                  onOpenVoucher={() => setShowVoucher(true)}
                  onViewBookings={onClose}
                />
              ) : isExpired ? (
                <PaymentExpired
                  onRefresh={handleRetryPayment}
                  onCancel={onClose}
                  isRefreshing={isInitiating}
                />
              ) : errorMessage ? (
                <PaymentFailed
                  errorMessage={errorMessage}
                  onRetry={handleRetryPayment}
                  onCancel={onClose}
                  isRetrying={isInitiating}
                />
              ) : (
                <>
                  {/* Reservation Breakdown */}
                  <PaymentSummary
                    booking={booking}
                    amount={totalAmount}
                    currency={booking.currency || 'USD'}
                  />

                  {/* Payment Method Selector (Only ABA KHQR and Cards) */}
                  <PaymentMethodSelector
                    selectedMethod={paymentMethod}
                    onSelect={(m) => setPaymentMethod(m)}
                    disabled={isInitiating || isVerifying}
                  />

                  {/* Selected Payment Method Presentation */}
                  {isInitiating ? (
                    <div className="p-8 text-center space-y-3 rounded-md border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-800/30">
                      <CircularSpinner size={28} className="text-[#002D62] dark:text-blue-400 mx-auto" />
                      <p className="text-xs font-bold text-slate-700 dark:text-zinc-300">
                        Connecting to ABA PayWay Official Gateway...
                      </p>
                      <p className="text-[11px] text-slate-400">
                        Generating real-time dynamic transaction payload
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
        </div>,
        document.body
      )}

      {/* Official Voucher Modal */}
      {showVoucher && (
        <BookingVoucherModal
          booking={{
            ...booking,
            payment_status: 'paid',
            status: 'confirmed',
          }}
          onClose={() => {
            setShowVoucher(false);
            if (onClose) onClose();
          }}
        />
      )}
    </>
  );
}
