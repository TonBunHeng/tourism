import { useState, useEffect } from 'react';
import { Clock, AlertTriangle } from 'lucide-react';

export default function PaymentCountdown({
  initialSeconds = 900,
  onExpire,
  isExpired = false,
}) {
  const [timeLeft, setTimeLeft] = useState(initialSeconds);

  useEffect(() => {
    setTimeLeft(initialSeconds);
  }, [initialSeconds]);

  useEffect(() => {
    if (isExpired || timeLeft <= 0) {
      if (timeLeft === 0 && onExpire) {
        onExpire();
      }
      return;
    }

    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          if (onExpire) onExpire();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [timeLeft, isExpired, onExpire]);

  const minutes = Math.floor(timeLeft / 60);
  const seconds = timeLeft % 60;
  const formattedTime = `${minutes}:${seconds < 10 ? '0' : ''}${seconds}`;

  const isLow = timeLeft > 0 && timeLeft <= 120; // under 2 minutes

  if (isExpired || timeLeft === 0) {
    return (
      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 text-xs font-bold">
        <AlertTriangle size={13} />
        <span>QR Expired</span>
      </div>
    );
  }

  return (
    <div
      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded text-xs font-bold transition ${
        isLow
          ? 'bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-300 animate-pulse'
          : 'bg-slate-100 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-slate-700 dark:text-zinc-300'
      }`}
    >
      <Clock size={13} className={isLow ? 'text-amber-500' : 'text-slate-400'} />
      <span>Expires in</span>
      <strong className="font-mono tracking-wider">{formattedTime}</strong>
    </div>
  );
}
