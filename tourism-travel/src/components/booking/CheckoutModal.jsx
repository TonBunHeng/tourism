import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  QrCode,
  CreditCard,
  Building,
  CheckCircle2,
  Clock,
  ShieldCheck,
  Copy,
  Check,
  AlertCircle,
  ExternalLink,
  Sparkles
} from 'lucide-react';
import travelService from '../../services/travelService';
import { useAlert } from '../../context/AlertContext';
import realtimeHub from '../../utils/realtimeHub';

export default function CheckoutModal({ isOpen = true, onClose, booking, onPaymentSuccess }) {
  const { showSuccess, showError } = useAlert();

  const [paymentMethod, setPaymentMethod] = useState('khqr');
  const [isInitiating, setIsInitiating] = useState(false);
  const [paymentData, setPaymentData] = useState(null);
  const [gatewayData, setGatewayData] = useState(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isPaid, setIsPaid] = useState(false);
  const [copiedText, setCopiedText] = useState(false);
  const [timeLeft, setTimeLeft] = useState(900); // 15 mins

  // Card Inputs
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvv, setCardCvv] = useState('');
  const [cardName, setCardName] = useState('');

  // Auto-initiate payment when modal opens or method changes
  useEffect(() => {
    if (!isOpen || !booking || isPaid) return;

    let isMounted = true;
    setIsInitiating(true);
    setPaymentData(null);
    setGatewayData(null);

    travelService.initiateBookingPayment(booking.id, {
      payment_method: paymentMethod,
      amount: booking.remaining_balance > 0 ? booking.remaining_balance : booking.total_price,
    })
      .then((res) => {
        if (!isMounted) return;
        if (res?.success) {
          setPaymentData(res.data?.payment);
          setGatewayData(res.data?.gateway);
        }
      })
      .catch((err) => {
        if (!isMounted) return;
        console.error('Failed to initiate payment:', err);
      })
      .finally(() => {
        if (isMounted) setIsInitiating(false);
      });

    return () => {
      isMounted = false;
    };
  }, [isOpen, booking, paymentMethod, isPaid]);

  // Countdown timer
  useEffect(() => {
    if (!isOpen || isPaid || timeLeft <= 0) return;
    const timer = setInterval(() => setTimeLeft((prev) => prev - 1), 1000);
    return () => clearInterval(timer);
  }, [isOpen, isPaid, timeLeft]);

  const formatTimer = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  const handleCopy = (text) => {
    navigator.clipboard.writeText(text);
    setCopiedText(true);
    setTimeout(() => setCopiedText(false), 2000);
  };

  // Verify / Simulate Payment
  const handleVerifyPayment = async () => {
    if (!paymentData?.id) return;
    setIsVerifying(true);

    try {
      const res = await travelService.verifyPayment(paymentData.id, {
        provider_tx_id: 'TXN-' + Math.random().toString(36).substring(2, 10).toUpperCase(),
        paid_amount: paymentData.amount,
      });

      if (res?.success) {
        setIsPaid(true);
        showSuccess('Payment verified successfully! Your booking is now confirmed.', 'Payment Succeeded');
        realtimeHub.emit('booking_updated', { bookingId: booking.id, paymentStatus: 'paid' });
        if (onPaymentSuccess) {
          onPaymentSuccess(res.data);
        }
      } else {
        showError(res?.message || 'Payment not detected yet. Please ensure the transfer is completed.');
      }
    } catch (err) {
      showError(err?.message || 'Unable to verify payment.');
    } finally {
      setIsVerifying(false);
    }
  };

  if (!isOpen || !booking) return null;

  const totalAmount = Number(booking.remaining_balance > 0 ? booking.remaining_balance : booking.total_price || 0);
  const amountKhr = Math.round(totalAmount * 4100).toLocaleString();

  return createPortal(
    <div className="fixed inset-0 z-[9990] flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm animate-alert-backdrop">
      <div className="w-full max-w-xl rounded-sm bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-zinc-800 bg-slate-50/50 dark:bg-zinc-800/40">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-full bg-[#002D62] text-white flex items-center justify-center font-bold text-xs">
              🇰🇭
            </div>
            <div>
              <span className="text-[10px] font-bold text-[#002D62] dark:text-blue-400 uppercase tracking-wider block">
                Secure Cambodian Checkout
              </span>
              <h2 className="text-base font-black text-slate-900 dark:text-white line-clamp-1">
                Pay for {booking.business?.name || 'Booking Reservation'}
              </h2>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-sm text-slate-400 hover:text-slate-700 dark:hover:text-white transition"
          >
            <X size={18} />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1 text-xs">
          {/* Success State */}
          {isPaid ? (
            <div className="py-8 text-center space-y-4">
              <div className="w-16 h-16 rounded-full bg-emerald-100 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 mx-auto flex items-center justify-center">
                <CheckCircle2 size={36} />
              </div>
              <div>
                <h3 className="text-xl font-black text-slate-900 dark:text-white">Payment Confirmed!</h3>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
                  Reference: <span className="font-mono font-bold text-slate-800 dark:text-zinc-200">{booking.booking_reference}</span>
                </p>
                <p className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold mt-1">
                  Total Paid: ${totalAmount.toFixed(2)} USD ({amountKhr} KHR)
                </p>
              </div>
              <div className="pt-4 flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-5 py-2.5 rounded-sm bg-[#002D62] hover:bg-[#001f44] text-white font-bold transition shadow-xs cursor-pointer"
                >
                  Done & View Bookings
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Order Summary Card */}
              <div className="p-4 rounded-sm bg-slate-50 dark:bg-zinc-800/60 border border-slate-200/80 dark:border-zinc-700/60 flex items-center justify-between">
                <div>
                  <div className="text-[10px] uppercase font-bold text-slate-400">Booking Summary</div>
                  <div className="font-extrabold text-sm text-slate-900 dark:text-white mt-0.5">
                    {booking.service?.name || booking.items?.[0]?.item_name || 'Tourism Service'}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                    Ref: <span className="font-mono font-semibold">{booking.booking_reference}</span> • {booking.number_of_guests || 1} guest(s)
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-lg font-black text-[#002D62] dark:text-blue-400">
                    ${totalAmount.toFixed(2)} USD
                  </div>
                  <div className="text-[10px] text-slate-400 font-medium">
                    ≈ {amountKhr} KHR
                  </div>
                </div>
              </div>

              {/* Payment Methods Selector */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-zinc-300 mb-2">
                  Select Payment Method
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { id: 'khqr', name: 'KHQR / Bakong', badge: 'Fastest', icon: QrCode },
                    { id: 'aba_payway', name: 'ABA PayWay', badge: 'Popular', icon: Building },
                    { id: 'credit_card', name: 'Credit Card', badge: 'Visa/MC', icon: CreditCard },
                    { id: 'bakong', name: 'Bakong App', badge: 'NBC', icon: Sparkles },
                  ].map((m) => {
                    const Icon = m.icon;
                    const isSelected = paymentMethod === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setPaymentMethod(m.id)}
                        className={`p-3 rounded-sm border text-left transition flex flex-col justify-between cursor-pointer ${
                          isSelected
                            ? 'border-[#002D62] bg-blue-50/50 dark:bg-blue-950/20 text-[#002D62] dark:text-blue-400 ring-1 ring-[#002D62]'
                            : 'border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-slate-600 dark:text-zinc-400 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-2">
                          <Icon size={18} />
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-xs bg-slate-200 dark:bg-zinc-700 text-slate-700 dark:text-zinc-300">
                            {m.badge}
                          </span>
                        </div>
                        <span className="font-extrabold text-[11px] block">{m.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Method Specific Display */}
              {paymentMethod === 'khqr' && (
                <div className="p-5 rounded-sm bg-gradient-to-b from-red-50/40 to-slate-50 dark:from-red-950/20 dark:to-zinc-800/60 border border-red-200/60 dark:border-red-900/40 text-center space-y-4">
                  {/* Bakong KHQR Header Banner */}
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-600 text-white font-black text-[10px] tracking-wider uppercase shadow-xs">
                    <span>KHQR</span> • <span>National Payment</span>
                  </div>

                  {/* KHQR Card & Realistic QR visual */}
                  <div className="mx-auto w-52 p-4 bg-white dark:bg-zinc-900 rounded-sm shadow-md border border-slate-200 dark:border-zinc-800 flex flex-col items-center space-y-3">
                    <div className="text-[11px] font-extrabold text-slate-900 dark:text-white tracking-tight">
                      {gatewayData?.merchant_name || 'AngkorVerses Official'}
                    </div>

                    {/* QR Code Container */}
                    <div className="w-40 h-40 bg-white p-2 border border-slate-200 rounded-sm flex items-center justify-center relative">
                      <div className="w-full h-full bg-slate-900 flex flex-col items-center justify-center p-2 rounded-xs">
                        <QrCode size={110} className="text-white" />
                        <div className="absolute inset-0 flex items-center justify-center">
                          <div className="w-8 h-8 rounded-full bg-red-600 text-white flex items-center justify-center text-[9px] font-black border-2 border-white shadow-xs">
                            KHQR
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="text-center">
                      <div className="text-sm font-black text-red-600 dark:text-red-400">
                        ${totalAmount.toFixed(2)} USD
                      </div>
                      <div className="text-[10px] text-slate-400 font-semibold">
                        {amountKhr} KHR
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-center gap-4 text-[11px] text-slate-500 dark:text-zinc-400">
                    <div className="flex items-center gap-1">
                      <Clock size={13} className="text-amber-500" />
                      <span>Expires in <strong className="font-mono text-slate-700 dark:text-zinc-200">{formatTimer(timeLeft)}</strong></span>
                    </div>
                    <span>•</span>
                    <button
                      type="button"
                      onClick={() => handleCopy(gatewayData?.qr_string || paymentData?.payment_reference || '')}
                      className="text-[#002D62] dark:text-blue-400 font-bold hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      {copiedText ? <Check size={12} /> : <Copy size={12} />}
                      <span>{copiedText ? 'Copied' : 'Copy Payload'}</span>
                    </button>
                  </div>

                  <p className="text-[11px] text-slate-500 max-w-sm mx-auto">
                    Scan with any Cambodian mobile banking app: <strong>ABA, Bakong, ACLEDA, Canadia, Wing, Sathapana</strong>.
                  </p>
                </div>
              )}

              {paymentMethod === 'aba_payway' && (
                <div className="p-5 rounded-sm bg-blue-50/50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-900/40 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="font-black text-sm text-[#002D62] dark:text-blue-400">ABA PayWay Gateway</h4>
                      <p className="text-[11px] text-slate-500">Pay directly with ABA Mobile or international card via PayWay.</p>
                    </div>
                    <div className="px-2.5 py-1 rounded bg-[#002D62] text-white text-[10px] font-black">
                      ABA
                    </div>
                  </div>

                  <div className="p-3.5 bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-sm space-y-2">
                    <div className="flex justify-between">
                      <span className="text-slate-400">Merchant:</span>
                      <span className="font-bold text-slate-800 dark:text-zinc-200">AngkorVerses AI Hospitality</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Transaction Ref:</span>
                      <span className="font-mono font-bold text-slate-800 dark:text-zinc-200">{paymentData?.payment_reference}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Amount Due:</span>
                      <span className="font-extrabold text-[#002D62] dark:text-blue-400">${totalAmount.toFixed(2)} USD</span>
                    </div>
                  </div>
                </div>
              )}

              {paymentMethod === 'credit_card' && (
                <div className="space-y-3">
                  <div>
                    <label className="block text-slate-700 dark:text-zinc-300 font-bold mb-1">Cardholder Name</label>
                    <input
                      type="text"
                      value={cardName}
                      onChange={(e) => setCardName(e.target.value)}
                      placeholder="Name as printed on card"
                      className="w-full px-3 py-2 rounded-sm bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-700 dark:text-zinc-300 font-bold mb-1">Card Number</label>
                    <input
                      type="text"
                      maxLength={19}
                      value={cardNumber}
                      onChange={(e) => setCardNumber(e.target.value)}
                      placeholder="4000 1234 5678 9010"
                      className="w-full px-3 py-2 rounded-sm bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-slate-900 dark:text-white font-mono"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-slate-700 dark:text-zinc-300 font-bold mb-1">Expiry Date</label>
                      <input
                        type="text"
                        maxLength={5}
                        value={cardExpiry}
                        onChange={(e) => setCardExpiry(e.target.value)}
                        placeholder="MM/YY"
                        className="w-full px-3 py-2 rounded-sm bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-slate-900 dark:text-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-700 dark:text-zinc-300 font-bold mb-1">CVV / CVC</label>
                      <input
                        type="password"
                        maxLength={4}
                        value={cardCvv}
                        onChange={(e) => setCardCvv(e.target.value)}
                        placeholder="123"
                        className="w-full px-3 py-2 rounded-sm bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-slate-900 dark:text-white font-mono"
                      />
                    </div>
                  </div>
                </div>
              )}

              {paymentMethod === 'bakong' && (
                <div className="p-4 rounded-sm bg-slate-50 dark:bg-zinc-800/60 border border-slate-200 dark:border-zinc-700 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-700 dark:text-zinc-200">Bakong Account ID</span>
                    <button
                      type="button"
                      onClick={() => handleCopy('tourism_settlement@aba')}
                      className="text-blue-600 hover:underline flex items-center gap-1 font-bold"
                    >
                      <Copy size={11} /> tourism_settlement@aba
                    </button>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-700 dark:text-zinc-200">Merchant Name</span>
                    <span>AngkorVerses National Tourism</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-700 dark:text-zinc-200">Transfer Note</span>
                    <span className="font-mono font-bold text-slate-900 dark:text-white">{paymentData?.payment_reference}</span>
                  </div>
                </div>
              )}

              {/* Action Buttons */}
              <div className="pt-2 border-t border-slate-100 dark:border-zinc-800 flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-slate-400 text-[11px]">
                  <ShieldCheck size={14} className="text-emerald-500" />
                  <span>256-bit TLS Encrypted</span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 rounded-sm border border-slate-200 dark:border-zinc-700 text-slate-600 dark:text-zinc-300 font-semibold hover:bg-slate-50 dark:hover:bg-zinc-800 transition"
                  >
                    Cancel
                  </button>

                  <button
                    type="button"
                    disabled={isVerifying || isInitiating}
                    onClick={handleVerifyPayment}
                    className="px-5 py-2 rounded-sm bg-[#002D62] hover:bg-[#001f44] text-white font-bold transition shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {isVerifying ? (
                      <>
                        <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        <span>Verifying...</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 size={14} />
                        <span>Confirm & Complete Payment</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
