import { useState } from 'react';
import { createPortal } from 'react-dom';
import { X, QrCode, CheckCircle2, AlertTriangle, Search, Clock, User, ShieldCheck, MapPin, Sparkles } from 'lucide-react';
import businessOwnerService from '../../services/businessOwnerService';
import { useAlert } from '../../context/AlertContext';

export default function QrScannerModal({ isOpen, onClose, onScanSuccess }) {
  const { showSuccess, showError } = useAlert();
  const [tokenInput, setTokenInput] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);
  const [verificationResult, setVerificationResult] = useState(null);
  const [verificationError, setVerificationError] = useState(null);

  if (!isOpen) return null;

  const handleVerify = async (tokenToTest = null) => {
    const token = (tokenToTest || tokenInput).trim();
    if (!token) {
      showError('Please enter or scan a QR code token.');
      return;
    }

    setIsVerifying(true);
    setVerificationResult(null);
    setVerificationError(null);

    try {
      const res = await businessOwnerService.verifyQrCode(token);
      if (res?.success) {
        setVerificationResult(res.data);
        showSuccess(`Pass validated! Checked in: ${res.data?.booking?.customer_name || 'Guest'}`);
        if (onScanSuccess) onScanSuccess(res.data);
      } else {
        setVerificationError(res?.message || 'Invalid or already scanned QR code.');
      }
    } catch (err) {
      setVerificationError(err?.message || 'Failed to verify QR pass.');
    } finally {
      setIsVerifying(false);
    }
  };

  const handleReset = () => {
    setTokenInput('');
    setVerificationResult(null);
    setVerificationError(null);
  };

  return createPortal(
    <div className="fixed inset-0 z-[9990] flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm animate-alert-backdrop">
      <div className="w-full max-w-lg rounded-sm bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-zinc-800 bg-[#002D62] text-white">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-sm bg-white/10 text-white">
              <QrCode size={18} />
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-blue-200 block">
                Operational Gate & Check-in
              </span>
              <h3 className="text-base font-black">
                Verify Customer QR Pass
              </h3>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-sm text-white/70 hover:text-white transition cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 space-y-6 overflow-y-auto flex-1 text-xs">
          {/* Visual Scanner Camera Simulation */}
          <div className="relative w-full h-44 bg-slate-950 rounded-sm overflow-hidden flex flex-col items-center justify-center border border-slate-800 shadow-inner">
            {/* Viewfinder Corner Brackets */}
            <div className="absolute inset-8 border border-white/20 rounded-xs pointer-events-none flex flex-col justify-between">
              <div className="flex justify-between">
                <div className="w-4 h-4 border-t-2 border-l-2 border-emerald-400" />
                <div className="w-4 h-4 border-t-2 border-r-2 border-emerald-400" />
              </div>
              <div className="flex justify-between">
                <div className="w-4 h-4 border-b-2 border-l-2 border-emerald-400" />
                <div className="w-4 h-4 border-b-2 border-r-2 border-emerald-400" />
              </div>
            </div>

            {/* Animated Laser Scanning Line */}
            <div className="absolute w-full h-0.5 bg-gradient-to-r from-transparent via-emerald-400 to-transparent shadow-[0_0_12px_#34d399] animate-pulse pointer-events-none" />

            <div className="z-10 text-center space-y-1">
              <QrCode size={36} className="text-white/40 mx-auto" />
              <p className="text-[11px] font-semibold text-slate-300">
                Scan Voucher Pass QR Code or Enter Token Below
              </p>
            </div>
          </div>

          {/* Manual Input Form */}
          <div className="space-y-2">
            <label className="block font-bold text-slate-700 dark:text-zinc-300">
              QR Code Token / Pass String
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleVerify();
                  }
                }}
                placeholder="Scan or paste AV-token (e.g. 1a2b3c...)"
                className="flex-1 px-3 py-2 rounded-sm bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#002D62]"
              />
              <button
                type="button"
                disabled={isVerifying || !tokenInput.trim()}
                onClick={() => handleVerify()}
                className="px-4 py-2 rounded-sm bg-[#002D62] hover:bg-[#001f44] text-white font-bold transition shadow-xs disabled:opacity-50 cursor-pointer flex items-center gap-1.5"
              >
                <Search size={13} />
                <span>{isVerifying ? 'Verifying...' : 'Verify Pass'}</span>
              </button>
            </div>
          </div>

          {/* Verification Result Card */}
          {verificationResult && (
            <div className="p-4 rounded-sm bg-emerald-50/80 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/50 space-y-3 animate-fade-in">
              <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 font-extrabold text-sm">
                <CheckCircle2 size={18} />
                <span>VALID PASS • CHECKED IN</span>
              </div>

              <div className="space-y-1.5 pt-2 border-t border-emerald-200/60 dark:border-emerald-900/40 text-slate-700 dark:text-zinc-300">
                <div className="flex justify-between">
                  <span className="text-slate-400">Guest Name:</span>
                  <strong className="text-slate-900 dark:text-white">{verificationResult.booking?.customer_name}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Reference:</span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white">{verificationResult.booking?.booking_reference}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Service:</span>
                  <span className="font-semibold">{verificationResult.booking?.service?.name || verificationResult.booking?.booking_type}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Total Guests:</span>
                  <span className="font-bold">{verificationResult.booking?.number_of_guests || 1} Person(s)</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Payment Status:</span>
                  <span className="font-bold uppercase text-emerald-600 dark:text-emerald-400">
                    {verificationResult.booking?.payment_status || 'PAID'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Check-in Timestamp:</span>
                  <span className="font-mono text-[11px] text-slate-600 dark:text-zinc-400">
                    {new Date(verificationResult.scanned_at || Date.now()).toLocaleTimeString()}
                  </span>
                </div>
              </div>

              <div className="pt-2 text-right">
                <button
                  type="button"
                  onClick={handleReset}
                  className="text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  Scan Next Customer →
                </button>
              </div>
            </div>
          )}

          {/* Verification Error Card */}
          {verificationError && (
            <div className="p-4 rounded-sm bg-red-50/80 dark:bg-red-950/20 border border-red-200 dark:border-red-900/40 space-y-2 animate-fade-in">
              <div className="flex items-center gap-2 text-red-700 dark:text-red-400 font-extrabold text-sm">
                <AlertTriangle size={18} />
                <span>Verification Failed</span>
              </div>
              <p className="text-xs text-red-600 dark:text-red-300">
                {verificationError}
              </p>
              <button
                type="button"
                onClick={handleReset}
                className="text-xs font-bold text-red-700 dark:text-red-400 hover:underline cursor-pointer"
              >
                Try Again
              </button>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-slate-100 dark:border-zinc-800 bg-slate-50/50 dark:bg-zinc-800/40 flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-sm text-xs font-semibold text-slate-600 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
          >
            Close Scanner
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
