import { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  QrCode,
  CheckCircle2,
  AlertTriangle,
  Search,
  Camera,
  CameraOff,
  SwitchCamera,
  Upload,
  Image as ImageIcon,
  X,
  Loader2,
  RefreshCw,
  Sparkles,
  Printer
} from 'lucide-react';
import jsQR from 'jsqr';
import businessOwnerService from '../../services/businessOwnerService';
import { useAlert } from '../../context/AlertContext';
import BookingVoucherModal from '../booking/BookingVoucherModal';

export default function QrScannerModal({ isOpen, onClose, onScanSuccess }) {
  const { showSuccess, showError } = useAlert();

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const scanLoopRef = useRef(null);
  const fileInputRef = useRef(null);

  const [tokenInput, setTokenInput] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [isCameraLoading, setIsCameraLoading] = useState(false);
  const [cameraError, setCameraError] = useState(null);
  const [facingMode, setFacingMode] = useState('environment'); // 'environment' (back) or 'user' (front)
  const [verificationResult, setVerificationResult] = useState(null);
  const [verificationError, setVerificationError] = useState(null);
  const [activeInvoiceBooking, setActiveInvoiceBooking] = useState(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  const isInsecureOrigin = typeof window !== 'undefined' && !window.isSecureContext;

  const stopCamera = useCallback(() => {
    if (scanLoopRef.current) {
      cancelAnimationFrame(scanLoopRef.current);
      scanLoopRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // Ignore track stop errors during cleanup
        }
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsCameraActive(false);
  }, []);

  const handleVerify = useCallback(async (tokenToTest = null) => {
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
        stopCamera();
        setVerificationResult(res.data);
        if (res.data?.booking) {
          setActiveInvoiceBooking(res.data.booking);
        }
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
  }, [tokenInput, stopCamera, showSuccess, showError, onScanSuccess]);

  // Real-time camera frame scanner
  const scanRealtimeFrame = useCallback(() => {
    if (!videoRef.current) return;
    const video = videoRef.current;

    if (video.readyState === video.HAVE_ENOUGH_DATA) {
      if (!canvasRef.current) {
        canvasRef.current = document.createElement('canvas');
      }
      const canvas = canvasRef.current;
      const width = video.videoWidth;
      const height = video.videoHeight;

      if (width > 0 && height > 0) {
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(video, 0, 0, width, height);

        const imageData = ctx.getImageData(0, 0, width, height);
        const code = jsQR(imageData.data, imageData.width, imageData.height, {
          inversionAttempts: 'dontInvert',
        });

        if (code && code.data && code.data.trim()) {
          const detectedToken = code.data.trim();
          setTokenInput(detectedToken);
          stopCamera();
          // Beep feedback if AudioContext is available
          try {
            const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
            const osc = audioCtx.createOscillator();
            const gain = audioCtx.createGain();
            osc.type = 'sine';
            osc.frequency.value = 880;
            gain.gain.value = 0.1;
            osc.connect(gain);
            gain.connect(audioCtx.destination);
            osc.start();
            osc.stop(audioCtx.currentTime + 0.12);
          } catch {
            // AudioContext may be blocked before user interaction
          }

          handleVerify(detectedToken);
          return;
        }
      }
    }

    scanLoopRef.current = requestAnimationFrame(scanRealtimeFrame);
  }, [stopCamera, handleVerify]);

  const startCamera = useCallback(async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setIsCameraActive(false);
      setIsCameraLoading(false);
      if (typeof window !== 'undefined' && !window.isSecureContext) {
        setCameraError(
          `Browser blocks live camera on non-HTTPS addresses (${window.location.host}). Upload or paste a QR image, or open via localhost / HTTPS.`
        );
      } else {
        setCameraError('Live camera is unavailable in this browser. You can upload or paste a QR image below.');
      }
      return;
    }

    stopCamera();
    setIsCameraLoading(true);
    setCameraError(null);

    try {
      const constraints = {
        audio: false,
        video: {
          facingMode: { ideal: facingMode },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.setAttribute('playsinline', 'true');
        await videoRef.current.play();
        setIsCameraActive(true);
        setIsCameraLoading(false);
        scanLoopRef.current = requestAnimationFrame(scanRealtimeFrame);
      }
    } catch (err) {
      console.warn('Real-time camera start failed:', err);
      setIsCameraActive(false);
      setIsCameraLoading(false);
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        setCameraError('Camera permission denied. Please allow camera access in browser site settings.');
      } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
        setCameraError('No camera found on this device. You can upload an image or type the token.');
      } else {
        setCameraError('Unable to start real-time camera. You can upload an image or enter the token.');
      }
    }
  }, [facingMode, stopCamera, scanRealtimeFrame]);

  // Start real-time camera automatically when modal is opened
  useEffect(() => {
    if (isOpen) {
      setTokenInput('');
      setVerificationResult(null);
      setVerificationError(null);
      setActiveInvoiceBooking(null);
      startCamera();
    } else {
      stopCamera();
    }

    return () => {
      stopCamera();
    };
  }, [isOpen, startCamera, stopCamera]);

  // Decode QR from an uploaded, dropped, or pasted image file
  const decodeQrFile = useCallback((file) => {
    if (!file || !file.type.startsWith('image/')) {
      showError('Please select a valid image file containing a QR code.');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, 0, 0, img.width, img.height);
        const imageData = ctx.getImageData(0, 0, img.width, img.height);

        const code = jsQR(imageData.data, imageData.width, imageData.height, {
          inversionAttempts: 'attemptBoth',
        });

        if (code && code.data && code.data.trim()) {
          const decoded = code.data.trim();
          stopCamera();
          setTokenInput(decoded);
          handleVerify(decoded);
        } else {
          showError('No QR code found in that image. Please try a clearer QR screenshot or photo.');
        }
      };
      img.src = event.target.result;
    };
    reader.readAsDataURL(file);
  }, [stopCamera, handleVerify, showError]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handlePaste = (e) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            decodeQrFile(file);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [isOpen, decodeQrFile]);

  if (!isOpen) return null;

  const handleReset = () => {
    setTokenInput('');
    setVerificationResult(null);
    setVerificationError(null);
    startCamera();
  };

  const handleClose = () => {
    stopCamera();
    onClose();
  };

  const toggleCameraFacingMode = () => {
    setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'));
  };

  const handleImageUpload = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) decodeQrFile(file);
  };

  return createPortal(
    <div
      onClick={handleClose}
      className="fixed inset-0 z-[9990] flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm animate-alert-backdrop"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-md bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-6 py-4 border-b border-blue-900/20 dark:border-zinc-800 bg-[#003E83] text-white">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded-md bg-white/10 text-white shrink-0">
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
            type="button"
            onClick={handleClose}
            className="p-1.5 rounded-md text-blue-100 hover:text-white hover:bg-white/10 transition cursor-pointer shrink-0"
            aria-label="Close scanner"
          >
            <X size={18} />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 space-y-5 overflow-y-auto flex-1 text-xs">
          {/* Real-time Video Viewfinder */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDraggingFile(true);
            }}
            onDragLeave={() => setIsDraggingFile(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDraggingFile(false);
              const file = e.dataTransfer?.files?.[0];
              if (file) decodeQrFile(file);
            }}
            className={`relative w-full h-56 bg-black rounded-md overflow-hidden flex flex-col items-center justify-center border shadow-inner transition-colors ${
              isDraggingFile ? 'border-emerald-400 ring-2 ring-emerald-400/50' : 'border-slate-800'
            }`}
          >
            {/* Live Camera Video Stream */}
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`w-full h-full object-cover transition-opacity duration-300 ${
                isCameraActive ? 'opacity-100' : 'opacity-0'
              }`}
            />

            {/* Viewfinder Target Reticle Frame */}
            <div className="absolute inset-8 border border-white/25 rounded-md pointer-events-none flex flex-col justify-between">
              <div className="flex justify-between">
                <div className="w-6 h-6 border-t-3 border-l-3 border-emerald-400 rounded-tl-sm shadow-[0_0_8px_#34d399]" />
                <div className="w-6 h-6 border-t-3 border-r-3 border-emerald-400 rounded-tr-sm shadow-[0_0_8px_#34d399]" />
              </div>
              <div className="flex justify-between">
                <div className="w-6 h-6 border-b-3 border-l-3 border-emerald-400 rounded-bl-sm shadow-[0_0_8px_#34d399]" />
                <div className="w-6 h-6 border-b-3 border-r-3 border-emerald-400 rounded-br-sm shadow-[0_0_8px_#34d399]" />
              </div>
            </div>

            {/* Real-time Animated Scanning Laser Sweep */}
            {isCameraActive && (
              <div className="absolute w-full h-0.5 bg-gradient-to-r from-transparent via-emerald-400 to-transparent shadow-[0_0_14px_#34d399] animate-pulse pointer-events-none" />
            )}

            {/* Real-Time Live Status Pill */}
            {isCameraActive && (
              <div className="absolute top-3 left-3 px-2 py-1 rounded-md bg-black/60 backdrop-blur-xs text-white text-[10px] font-bold flex items-center gap-1.5 border border-white/10">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                <span>Live Scanner Active</span>
              </div>
            )}

            {/* Camera Switch Controls */}
            {isCameraActive && (
              <button
                type="button"
                onClick={toggleCameraFacingMode}
                className="absolute top-3 right-3 p-1.5 rounded-md bg-black/60 backdrop-blur-xs hover:bg-black/80 text-white text-[11px] font-semibold flex items-center gap-1 border border-white/10 transition cursor-pointer"
                title="Switch Camera (Front/Back)"
              >
                <SwitchCamera size={13} />
                <span>Flip</span>
              </button>
            )}

            {/* Loading Camera State */}
            {isCameraLoading && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/90 text-white space-y-2 z-10">
                <Loader2 size={30} className="text-emerald-400 animate-spin" />
                <p className="text-xs font-semibold">Starting real-time camera...</p>
              </div>
            )}

            {/* Camera Error or Off Overlay */}
            {!isCameraActive && !isCameraLoading && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/90 text-white p-6 text-center space-y-3 z-10">
                <CameraOff size={32} className="text-slate-400 mx-auto" />
                <p className="text-xs font-medium text-slate-300 max-w-sm leading-relaxed">
                  {cameraError || 'Camera is currently stopped.'}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#003E83] hover:bg-[#002e62] text-white font-bold text-xs transition cursor-pointer shadow-xs"
                  >
                    <Upload size={13} />
                    <span>Upload / Paste QR Photo</span>
                  </button>
                  {isInsecureOrigin && typeof window !== 'undefined' && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1' ? (
                    <a
                      href={`${window.location.protocol}//localhost${window.location.port ? `:${window.location.port}` : ''}${window.location.pathname}${window.location.search}`}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition cursor-pointer shadow-xs"
                    >
                      <Camera size={13} />
                      <span>Use Localhost for Camera</span>
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={startCamera}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition cursor-pointer shadow-xs"
                    >
                      <RefreshCw size={13} />
                      <span>Restart Live Camera</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Bottom Live Instructions */}
            {isCameraActive && (
              <div className="absolute bottom-3 inset-x-0 text-center pointer-events-none">
                <span className="px-3 py-1 rounded-full bg-black/65 backdrop-blur-xs text-slate-200 text-[10px] font-semibold border border-white/10 shadow-xs">
                  Point camera at customer QR voucher pass
                </span>
              </div>
            )}
          </div>

          {/* Hidden File Input for fallback photo */}
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleImageUpload}
            accept="image/*"
            className="hidden"
          />

          {/* Manual Input Form */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="block font-bold text-slate-700 dark:text-zinc-300">
                QR Code Token / Pass String
              </label>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="text-[11px] font-semibold text-[#003E83] dark:text-blue-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                title="Select photo from files if camera is unavailable"
              >
                <Upload size={11} />
                <span>Select photo file instead</span>
              </button>
            </div>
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
                placeholder="Scan pass with camera or paste AV-token here"
                className="flex-1 min-w-0 px-3 py-2 rounded-md bg-gray-50 dark:bg-zinc-800 border border-gray-200 dark:border-zinc-700 text-xs font-mono text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-zinc-500 focus:outline-none focus:ring-1 focus:ring-[#003E83] dark:focus:ring-blue-500 transition"
              />
              <button
                type="button"
                disabled={isVerifying || !tokenInput.trim()}
                onClick={() => handleVerify()}
                className="px-4 py-2 rounded-md bg-[#003E83] hover:bg-[#002e62] text-white font-bold transition shadow-xs disabled:opacity-50 cursor-pointer flex items-center gap-1.5 shrink-0"
              >
                <Search size={13} />
                <span>{isVerifying ? 'Verifying...' : 'Verify Pass'}</span>
              </button>
            </div>
          </div>

          {/* Verification Result Card */}
          {verificationResult && (
            <div className="p-4 rounded-md bg-emerald-50/80 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/50 space-y-3 animate-fade-in">
              <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 font-extrabold text-sm">
                <CheckCircle2 size={18} />
                <span>VALID PASS • CHECKED IN</span>
              </div>

              <div className="space-y-1.5 pt-2 border-t border-emerald-200/60 dark:border-emerald-900/40 text-gray-700 dark:text-zinc-300">
                <div className="flex justify-between gap-3">
                  <span className="text-gray-500 dark:text-zinc-400 shrink-0">Guest Name:</span>
                  <strong className="text-gray-900 dark:text-white truncate text-right">{verificationResult.booking?.customer_name || 'Direct Customer'}</strong>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-gray-500 dark:text-zinc-400 shrink-0">Reference:</span>
                  <span className="font-mono font-bold text-gray-900 dark:text-white truncate text-right">{verificationResult.booking?.booking_reference || verificationResult.booking?.id}</span>
                </div>
                {verificationResult.booking?.invoices?.[0]?.invoice_number && (
                  <div className="flex justify-between gap-3">
                    <span className="text-gray-500 dark:text-zinc-400 shrink-0">Invoice #:</span>
                    <span className="font-mono font-bold text-[#003E83] dark:text-blue-400 truncate text-right">{verificationResult.booking.invoices[0].invoice_number}</span>
                  </div>
                )}
                <div className="flex justify-between gap-3">
                  <span className="text-gray-500 dark:text-zinc-400 shrink-0">Service:</span>
                  <span className="font-semibold truncate text-right">{verificationResult.booking?.service_name || verificationResult.booking?.service?.name || verificationResult.booking?.items?.[0]?.item_name || verificationResult.booking?.booking_type || 'Tour Offering'}</span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-gray-500 dark:text-zinc-400 shrink-0">Total Guests:</span>
                  <span className="font-bold text-right">{verificationResult.booking?.number_of_guests || verificationResult.booking?.guests_count || 1} Person(s)</span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-gray-500 dark:text-zinc-400 shrink-0">Total Amount:</span>
                  <span className="font-bold text-gray-900 dark:text-white text-right">
                    ${Number(verificationResult.booking?.total_price || verificationResult.booking?.total_amount || 0).toFixed(2)} {verificationResult.booking?.currency || 'USD'}
                  </span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-gray-500 dark:text-zinc-400 shrink-0">Payment Status:</span>
                  <span className="font-bold uppercase text-emerald-600 dark:text-emerald-400 text-right">
                    {verificationResult.booking?.payment_status || 'PAID'}
                  </span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-gray-500 dark:text-zinc-400 shrink-0">Check-in Timestamp:</span>
                  <span className="font-mono text-[11px] text-gray-600 dark:text-zinc-400 text-right">
                    {new Date(verificationResult.scanned_at || Date.now()).toLocaleTimeString()}
                  </span>
                </div>
              </div>

              <div className="pt-2 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setActiveInvoiceBooking(verificationResult.booking)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#003E83] hover:bg-[#002e62] text-white text-xs font-bold transition shadow-xs cursor-pointer"
                >
                  <Printer size={12} />
                  <span>View / Print Invoice</span>
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  <RefreshCw size={12} />
                  <span>Scan Next Customer</span>
                </button>
              </div>
            </div>
          )}

          {/* Verification Error Card */}
          {verificationError && (
            <div className="p-4 rounded-md bg-red-50/80 dark:bg-red-950/20 border border-red-200 dark:border-red-900/40 space-y-2 animate-fade-in">
              <div className="flex items-center gap-2 text-red-700 dark:text-red-400 font-extrabold text-sm">
                <AlertTriangle size={18} />
                <span>Verification Failed</span>
              </div>
              <p className="text-xs text-red-600 dark:text-red-300">
                {verificationError}
              </p>
              <div className="flex items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={handleReset}
                  className="text-xs font-bold text-red-700 dark:text-red-400 hover:underline cursor-pointer flex items-center gap-1"
                >
                  <RefreshCw size={12} />
                  <span>Clear & Resume Scanning</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-gray-100 dark:border-zinc-800 bg-gray-50/50 dark:bg-zinc-800/40 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {isCameraActive ? (
              <button
                type="button"
                onClick={stopCamera}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-gray-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-gray-700 dark:text-zinc-200 hover:bg-gray-50 dark:hover:bg-zinc-700 text-xs font-semibold transition cursor-pointer shadow-xs"
              >
                <CameraOff size={13} />
                <span>Pause Camera</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={startCamera}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition cursor-pointer shadow-xs"
              >
                <Camera size={13} />
                <span>Start Camera</span>
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="px-4 py-2 rounded-md border border-gray-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:bg-gray-50 dark:hover:bg-zinc-700 text-xs font-semibold text-gray-700 dark:text-zinc-200 transition cursor-pointer shadow-xs"
          >
            Close Scanner
          </button>
        </div>
      </div>
      {activeInvoiceBooking && (
        <BookingVoucherModal
          booking={activeInvoiceBooking}
          onClose={() => setActiveInvoiceBooking(null)}
        />
      )}
    </div>,
    document.body
  );
}
