import { useState } from 'react';
import { createPortal } from 'react-dom';
import { X, AlertTriangle, ShieldCheck, DollarSign, Clock, HelpCircle } from 'lucide-react';
import travelService from '../../services/travelService';
import { useAlert } from '../../context/AlertContext';

export default function RefundRequestModal({ booking, onClose, onSuccess }) {
  const { showSuccess, showError } = useAlert();
  const [reason, setReason] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!booking) return null;

  const paidAmount = Number(booking.paid_amount || 0);

  // Calculate estimated refund tier based on service date
  const targetDateStr = booking.check_in_date || booking.booking_date;
  const targetDate = targetDateStr ? new Date(targetDateStr) : new Date();
  const now = new Date();
  const diffHours = (targetDate - now) / (1000 * 60 * 60);

  let refundRate = 1.0;
  let tierLabel = 'Full Refund (> 48 hours notice)';
  let feePercentage = 0;

  if (diffHours < 24) {
    refundRate = 0;
    tierLabel = 'Non-refundable (< 24 hours notice)';
    feePercentage = 100;
  } else if (diffHours < 48) {
    refundRate = 0.5;
    tierLabel = 'Partial Refund (24–48 hours notice)';
    feePercentage = 50;
  }

  const estimatedRefund = Math.round(paidAmount * refundRate * 100) / 100;
  const estimatedFee = Math.round(paidAmount * (feePercentage / 100) * 100) / 100;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!reason.trim()) {
      showError('Please explain why you are requesting a refund or cancellation.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await travelService.requestBookingRefund(booking.id, { reason: reason.trim() });
      if (res?.success) {
        showSuccess('Your cancellation and refund claim has been submitted to the business and platform team for review.', 'Refund Request Submitted');
        if (onSuccess) onSuccess();
        onClose();
      } else {
        showError(res?.message || 'Failed to submit refund request.');
      }
    } catch (err) {
      showError(err?.message || 'Unable to submit refund request.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[9990] flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm animate-alert-backdrop">
      <div className="w-full max-w-lg rounded-sm bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-zinc-800 bg-amber-50/50 dark:bg-amber-950/20">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-sm bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-400">
              <AlertTriangle size={18} />
            </div>
            <div>
              <span className="text-[10px] font-bold text-amber-700 dark:text-amber-400 uppercase tracking-wider block">
                Booking Cancellation & Refund
              </span>
              <h3 className="text-base font-black text-slate-900 dark:text-white">
                Request Refund for #{booking.booking_reference}
              </h3>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-sm text-slate-400 hover:text-slate-700 dark:hover:text-white transition cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-5 overflow-y-auto flex-1 text-xs">
          {/* Policy Overview Box */}
          <div className="p-4 rounded-sm bg-slate-50 dark:bg-zinc-800/60 border border-slate-200 dark:border-zinc-700/60 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-500">Service:</span>
              <span className="font-bold text-slate-900 dark:text-white">{booking.business?.name}</span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-500">Scheduled Date:</span>
              <span className="font-bold text-slate-900 dark:text-white">{targetDateStr || 'N/A'}</span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-500">Total Paid Amount:</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">${paidAmount.toFixed(2)} USD</span>
            </div>

            <div className="pt-2 border-t border-slate-200 dark:border-zinc-700 space-y-1.5">
              <div className="flex items-center gap-1.5 font-bold text-slate-800 dark:text-zinc-200">
                <Clock size={13} className="text-amber-600" />
                <span>Policy Evaluation: {tierLabel}</span>
              </div>
              <div className="grid grid-cols-2 gap-2 pt-1 text-[11px]">
                <div className="p-2 rounded bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800">
                  <span className="text-slate-400 block">Est. Cancellation Fee:</span>
                  <span className="font-bold text-red-500">${estimatedFee.toFixed(2)} ({feePercentage}%)</span>
                </div>
                <div className="p-2 rounded bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800">
                  <span className="text-slate-400 block">Est. Refundable Amount:</span>
                  <span className="font-black text-emerald-600 dark:text-emerald-400">${estimatedRefund.toFixed(2)}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Reason Input */}
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-700 dark:text-zinc-300">
              Reason for Cancellation <span className="text-red-500">*</span>
            </label>
            <textarea
              required
              rows={4}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Please describe why you are requesting to cancel (e.g. flight delay, itinerary change, emergency, or dissatisfaction)..."
              className="w-full px-3 py-2.5 rounded-sm bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#002D62]"
            />
            <p className="text-[11px] text-slate-400">
              The business operator and platform administrators will review your request in accordance with the cancellation policy.
            </p>
          </div>

          {/* Footer Actions */}
          <div className="pt-3 border-t border-slate-100 dark:border-zinc-800 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-sm text-xs font-semibold text-slate-600 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
            >
              Back
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 rounded-sm bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition shadow-xs disabled:opacity-50 cursor-pointer"
            >
              {isSubmitting ? 'Submitting Request...' : 'Confirm Cancellation & Submit Claim'}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
