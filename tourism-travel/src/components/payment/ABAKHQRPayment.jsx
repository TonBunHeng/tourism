import { useState } from 'react';
import { Smartphone, RefreshCw, CheckCircle2, ShieldCheck } from 'lucide-react';
import PaymentQRDisplay from './PaymentQRDisplay';
import PaymentCountdown from './PaymentCountdown';
import PaymentStatus from './PaymentStatus';
import { CircularSpinner } from '../common/LoadingSpinner';

export default function ABAKHQRPayment({
  booking,
  amount,
  currency = 'USD',
  gatewayData,
  paymentData,
  onVerifyPayment,
  isVerifying = false,
  onExpire,
  isExpired = false,
}) {
  const [copied, setCopied] = useState(false);

  const handleCopyPayload = () => {
    const text = gatewayData?.qr_string || paymentData?.payment_reference || '';
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-4">
      {/* KHQR Top Banner */}
      <div className="flex items-center justify-between flex-wrap gap-2 px-1">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-full bg-[#002D62] text-white flex items-center justify-center font-black text-[9px] shadow-2xs">
            ABA
          </div>
          <div>
            <span className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wider">
              ABA PAYWAY KHQR
            </span>
            <span className="text-[10px] text-slate-400 block -mt-0.5">
              Bakong Dynamic National QR
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <PaymentCountdown
            initialSeconds={900}
            onExpire={onExpire}
            isExpired={isExpired}
          />
          <PaymentStatus status={paymentData?.status || 'pending'} />
        </div>
      </div>

      {/* Dynamic QR Display Component */}
      <div className="p-4 rounded-md bg-gradient-to-b from-red-50/50 via-slate-50 to-white dark:from-red-950/20 dark:via-zinc-900 dark:to-zinc-900 border border-red-200/60 dark:border-red-900/40">
        <PaymentQRDisplay
          qrImage={gatewayData?.qr_image}
          qrString={gatewayData?.qr_string}
          merchantName={gatewayData?.merchant_name || 'AngkorVerses Official'}
          amount={amount}
          currency={currency}
          bookingReference={booking?.booking_reference}
          tranId={gatewayData?.tran_id || paymentData?.payment_reference}
          onCopyPayload={handleCopyPayload}
          isCopied={copied}
        />

        {/* Real-time Instructions */}
        <div className="mt-4 pt-3 border-t border-slate-200/80 dark:border-zinc-800 text-center space-y-2">
          <div className="flex items-center justify-center gap-2 text-xs font-bold text-slate-700 dark:text-zinc-200">
            <Smartphone size={14} className="text-[#002D62] dark:text-blue-400" />
            <span>Open your Cambodian mobile banking app to scan</span>
          </div>

          <p className="text-[11px] text-slate-500 dark:text-zinc-400 max-w-sm mx-auto leading-relaxed">
            Supported banks: <strong>ABA Mobile, Bakong App, ACLEDA, Canadia, Wing, Sathapana, Chip Mong</strong>, and all 35+ partner institutions.
          </p>

          {/* Deep link button if mobile user */}
          {gatewayData?.abapay_deeplink && (
            <div className="pt-1">
              <a
                href={gatewayData.abapay_deeplink}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#002D62] hover:bg-[#001f44] text-white text-xs font-bold transition shadow-2xs"
              >
                <span>Open in ABA Mobile App</span>
              </a>
            </div>
          )}
        </div>
      </div>

      {/* Manual Status Verification Action */}
      <div className="flex items-center justify-between pt-2">
        <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
          <ShieldCheck size={14} className="text-emerald-500" />
          <span>Real-time Bank Verification</span>
        </div>

        <button
          type="button"
          disabled={isVerifying || isExpired}
          onClick={onVerifyPayment}
          className="px-4 py-2 rounded-md bg-[#002D62] hover:bg-[#001f44] text-white text-xs font-bold transition shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          {isVerifying ? (
            <>
              <CircularSpinner size={13} className="text-white" />
              <span>Verifying with ABA...</span>
            </>
          ) : (
            <>
              <CheckCircle2 size={13} />
              <span>I Have Completed Payment</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
