import { useState, useEffect, useMemo } from 'react';
import { Compass, MapPin, UserCheck, CreditCard, ChevronDown } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useAlert } from '../../context/AlertContext';
import travelService from '../../services/travelService';
import realtimeHub from '../../utils/realtimeHub';
import ModalPortal from '../common/ModalPortal';

function parseNumericPrice(raw) {
  if (typeof raw === 'number' && !Number.isNaN(raw)) return raw;
  const match = String(raw || '').match(/(\d+(?:\.\d+)?)/);
  return match ? Number(match[1]) : 0;
}

export default function BookingEngineModal({ isOpen, onClose, mode, item, onBookingCreated }) {
  const { user } = useAuth();
  const { showSuccess, showError } = useAlert();

  const todayStr = useMemo(() => new Date().toISOString().split('T')[0], []);

  const [packageTier, setPackageTier] = useState('');
  const [preferredLanguage, setPreferredLanguage] = useState('English');
  const [customerName, setCustomerName] = useState(user?.name || '');
  const [customerPhone, setCustomerPhone] = useState(user?.phone || '');
  const [customerEmail, setCustomerEmail] = useState(user?.email || '');
  const [bookingDate, setBookingDate] = useState(todayStr);
  const [bookingTime, setBookingTime] = useState('10:00');
  const [guestsCount, setGuestsCount] = useState(1);
  const [daysCount, setDaysCount] = useState(2);
  const [specialRequests, setSpecialRequests] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const options = useMemo(() => {
    if (!item) return [];

    if (mode === 'destination') {
      const entryFee = parseNumericPrice(item.price ?? item.entrance_fee);
      const list = [];
      if (entryFee > 0) {
        list.push({
          value: 'entrance_pass',
          label: `Entrance & Audio Guide Pass — $${entryFee.toFixed(2)}/guest`,
          unitPrice: entryFee,
        });
      }
      list.push(
        {
          value: 'guided_visit',
          label: `Guided Heritage Visit — $${(entryFee + 15).toFixed(2)}/guest`,
          unitPrice: entryFee + 15,
        },
        {
          value: 'cultural_tour',
          label: `Half-Day Cultural Tour & Docent — $${(entryFee + 28).toFixed(2)}/guest`,
          unitPrice: entryFee + 28,
        },
        {
          value: 'vip_tour',
          label: `Private VIP Tour + Hotel Pickup — $${(entryFee + 48).toFixed(2)}/guest`,
          unitPrice: entryFee + 48,
        }
      );
      return list;
    }

    if (mode === 'tour') {
      const base = Number(item.price) > 0 ? Number(item.price) : 35;
      return [
        {
          value: 'standard',
          label: `Standard Group Package — $${base.toFixed(2)}/guest`,
          unitPrice: base,
        },
        {
          value: 'private',
          label: `Private Guided Tour (+Private Transport) — $${(base + 25).toFixed(2)}/guest`,
          unitPrice: base + 25,
        },
        {
          value: 'vip',
          label: `VIP All-Inclusive Package (Meals & Guide) — $${(base + 50).toFixed(2)}/guest`,
          unitPrice: base + 50,
        },
      ];
    }

    if (mode === 'guide') {
      const rate = Number(item.daily_rate) > 0 ? Number(item.daily_rate) : 38;
      return [
        {
          value: 'full_day',
          label: `Full-Day Private Guiding (8 hrs) — $${rate.toFixed(2)}/day`,
          unitPrice: rate,
        },
        {
          value: 'half_day',
          label: `Half-Day Highlights Guiding (4 hrs) — $${(Math.round(rate * 0.6 * 100) / 100).toFixed(2)}/session`,
          unitPrice: Math.round(rate * 0.6 * 100) / 100,
        },
        {
          value: 'multi_day',
          label: `Multi-Day Tour Expedition — $${rate.toFixed(2)}/day`,
          unitPrice: rate,
        },
      ];
    }

    return [];
  }, [mode, item]);

  useEffect(() => {
    if (!isOpen || !item) return;
    setPackageTier(options[0]?.value || '');
    setCustomerName((prev) => prev || user?.name || '');
    setCustomerPhone((prev) => prev || user?.phone || '');
    setCustomerEmail((prev) => prev || user?.email || '');
    setBookingDate((prev) => prev || todayStr);
    setBookingTime('10:00');
    setGuestsCount(1);
    setDaysCount(2);
    setSpecialRequests('');
    if (mode === 'guide' && Array.isArray(item.languages) && item.languages.length > 0) {
      setPreferredLanguage(item.languages.includes('English') ? 'English' : item.languages[0]);
    } else {
      setPreferredLanguage('English');
    }
  }, [isOpen, item, mode, options, todayStr, user]);

  if (!isOpen || !item) return null;

  const selectedOption = options.find((o) => o.value === packageTier) || options[0];
  const unitPrice = Number(selectedOption?.unitPrice || 0);
  const safeGuests = Math.max(1, Number(guestsCount) || 1);
  const safeDays = Math.max(1, Number(daysCount) || 1);

  const billMultiplier =
    mode === 'guide'
      ? packageTier === 'multi_day'
        ? safeDays
        : 1
      : safeGuests;

  const totalAmount = Number((unitPrice * billMultiplier).toFixed(2));

  const pricingSummaryText =
    mode === 'guide'
      ? packageTier === 'multi_day'
        ? `$${unitPrice.toFixed(2)} × ${safeDays} day(s) (${safeGuests} guest(s))`
        : packageTier === 'half_day'
          ? `$${unitPrice.toFixed(2)} × 1 half-day session (${safeGuests} guest(s))`
          : `$${unitPrice.toFixed(2)} × 1 full day (${safeGuests} guest(s))`
      : `$${unitPrice.toFixed(2)} × ${safeGuests} guest(s)`;

  const engineConfig = {
    destination: {
      icon: MapPin,
      badge: 'DESTINATION RESERVATION ENGINE',
      title: `Book Experience at ${item.name}`,
      selectLabel: 'Select Experience / Package',
      notesLabel: 'Special Notes or Pickup Requests',
      notesPlaceholder: 'Hotel pickup location, accessibility needs, preferred guide focus...',
    },
    tour: {
      icon: Compass,
      badge: 'TOUR PACKAGE RESERVATION ENGINE',
      title: `Book ${item.title}`,
      selectLabel: 'Select Tour Package Tier',
      notesLabel: 'Special Notes or Pick-up Details',
      notesPlaceholder: 'Hotel pickup details, dietary preferences, celebration notes...',
    },
    guide: {
      icon: UserCheck,
      badge: 'CERTIFIED GUIDE RESERVATION ENGINE',
      title: `Book Guide: ${item.name}`,
      selectLabel: 'Select Guiding Session',
      notesLabel: 'Trip Notes & Preferred Itinerary',
      notesPlaceholder: 'Temples or destinations to visit, pickup point, special interests...',
    },
  }[mode];

  const EngineIcon = engineConfig.icon;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!customerName.trim() || !customerPhone.trim()) {
      showError('Please enter your name and phone contact.');
      return;
    }
    if (!bookingDate) {
      showError('Please select a reservation date.');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        booking_type: mode,
        business_id: item.business_id ? Number(item.business_id) : undefined,
        place_id: mode === 'destination' ? Number(item.id) : undefined,
        tour_id: mode === 'tour' ? Number(item.id) : undefined,
        guide_id: mode === 'guide' ? Number(item.id) : undefined,
        package_tier: selectedOption?.value,
        preferred_language: mode !== 'destination' ? preferredLanguage : undefined,
        customer_name: customerName.trim(),
        customer_phone: customerPhone.trim(),
        customer_email: customerEmail.trim() || undefined,
        booking_date: bookingDate,
        booking_time: bookingTime || '10:00',
        number_of_guests: safeGuests,
        guests_count: safeGuests,
        unit_count: mode === 'guide' && packageTier === 'multi_day' ? safeDays : 1,
        special_requests: specialRequests.trim() || undefined,
        total_price: totalAmount,
        total_amount: totalAmount,
        currency: 'USD',
      };

      const res = await travelService.createBooking(payload);
      if (res?.success) {
        const createdBooking = res.data?.booking || (res.data?.id ? res.data : null);
        showSuccess(
          `Your reservation has been placed successfully! Reference: ${createdBooking?.booking_reference || 'Confirmed'}.`,
          'Booking Confirmed'
        );
        realtimeHub.emit('booking_updated', { bookingId: createdBooking?.id });
        onClose();
        if (onBookingCreated && createdBooking) {
          onBookingCreated(createdBooking);
        }
      } else {
        showError(res?.message || 'Failed to place booking.');
      }
    } catch (err) {
      showError(err?.message || 'Unable to submit booking to database.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const languageOptions =
    mode === 'guide' && Array.isArray(item.languages) && item.languages.length > 0
      ? item.languages
      : ['English', 'Khmer', 'French', 'Mandarin', 'Japanese', 'German', 'Spanish'];

  return (
    <ModalPortal onClose={onClose}>
      <div className="fixed inset-0 z-[9990] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-alert-backdrop">
        <div className="w-full max-w-xl rounded-md bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 p-6 sm:p-8 shadow-2xl animate-alert-popup space-y-5 max-h-[90vh] overflow-y-auto">
          {/* Header matching BusinessDetails Reservation Engine */}
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-zinc-800 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-md bg-[#002D62]/10 dark:bg-blue-500/10 text-[#002D62] dark:text-blue-400 shrink-0">
                <EngineIcon size={18} />
              </div>
              <div>
                <span className="text-[10px] font-bold text-[#002D62] dark:text-blue-400 uppercase tracking-wider block">
                  {engineConfig.badge}
                </span>
                <h3 className="text-base font-black text-slate-900 dark:text-white line-clamp-1">
                  {engineConfig.title}
                </h3>
              </div>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Experience / Package Tier */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-zinc-300 mb-1">
                {engineConfig.selectLabel}
              </label>
              <div className="relative">
                <select
                  value={packageTier}
                  onChange={(e) => setPackageTier(e.target.value)}
                  className="appearance-none w-full pl-3.5 pr-9 py-2.5 rounded-md bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#002D62] cursor-pointer"
                >
                  {options.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <ChevronDown size={15} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
              </div>
            </div>

            {/* Preferred Language & Multi-Day Duration */}
            {(mode === 'tour' || mode === 'guide') && (
              <div className={`grid grid-cols-1 ${mode === 'guide' && packageTier === 'multi_day' ? 'sm:grid-cols-2' : ''} gap-3`}>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-zinc-300 mb-1">
                    Preferred Language
                  </label>
                  <div className="relative">
                    <select
                      value={preferredLanguage}
                      onChange={(e) => setPreferredLanguage(e.target.value)}
                      className="appearance-none w-full pl-3.5 pr-9 py-2 rounded-md bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#002D62] cursor-pointer"
                    >
                      {languageOptions.map((lang) => (
                        <option key={lang} value={lang}>
                          {lang}
                        </option>
                      ))}
                    </select>
                    <ChevronDown size={15} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  </div>
                </div>

                {mode === 'guide' && packageTier === 'multi_day' && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-zinc-300 mb-1">
                      Number of Days
                    </label>
                    <input
                      type="number"
                      min="2"
                      max="30"
                      value={daysCount}
                      onChange={(e) => setDaysCount(Math.max(2, parseInt(e.target.value, 10) || 2))}
                      className="w-full px-3 py-2 rounded-md bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#002D62]"
                    />
                  </div>
                )}
              </div>
            )}

            {/* Customer Contact Details */}
            <div className="pt-2 border-t border-slate-100 dark:border-zinc-800 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-zinc-300 mb-1">
                    Your Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Full Name"
                    className="w-full px-3 py-2 rounded-md bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#002D62]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-zinc-300 mb-1">
                    Phone Contact <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="tel"
                    required
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="+855 12 345 678"
                    className="w-full px-3 py-2 rounded-md bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#002D62]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-zinc-300 mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  placeholder="your.email@example.com"
                  className="w-full px-3 py-2 rounded-md bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#002D62]"
                />
              </div>
            </div>

            {/* Date, Time, Guests */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-zinc-300 mb-1">
                  Date <span className="text-red-500">*</span>
                </label>
                <input
                  type="date"
                  required
                  min={todayStr}
                  value={bookingDate}
                  onChange={(e) => setBookingDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-md bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#002D62]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-zinc-300 mb-1">
                  Time
                </label>
                <input
                  type="time"
                  value={bookingTime}
                  onChange={(e) => setBookingTime(e.target.value)}
                  className="w-full px-3 py-2 rounded-md bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#002D62]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-zinc-300 mb-1">
                  Guests
                </label>
                <input
                  type="number"
                  min="1"
                  max="50"
                  value={guestsCount}
                  onChange={(e) => setGuestsCount(Math.max(1, parseInt(e.target.value, 10) || 1))}
                  className="w-full px-3 py-2 rounded-md bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#002D62]"
                />
              </div>
            </div>

            {/* Special Notes */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-zinc-300 mb-1">
                {engineConfig.notesLabel}
              </label>
              <textarea
                rows={2}
                value={specialRequests}
                onChange={(e) => setSpecialRequests(e.target.value)}
                placeholder={engineConfig.notesPlaceholder}
                className="w-full px-3 py-2 rounded-md bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#002D62]"
              />
            </div>

            {/* Pricing Breakdown */}
            <div className="p-3.5 rounded-md bg-slate-50 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700/60 flex items-center justify-between text-xs">
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400 block">Pricing Breakdown</span>
                <span className="text-slate-600 dark:text-zinc-300 font-medium">{pricingSummaryText}</span>
              </div>
              <div className="text-right">
                <div className="font-mono text-sm sm:text-base font-black text-[#002D62] dark:text-blue-400">
                  Total Due: ${totalAmount.toFixed(2)} USD
                </div>
              </div>
            </div>

            {/* Actions */}
            <div className="pt-3 border-t border-slate-100 dark:border-zinc-800 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-md border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:bg-slate-50 dark:hover:bg-zinc-700 text-xs font-semibold text-slate-700 dark:text-zinc-200 transition cursor-pointer shadow-2xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-5 py-2 rounded-md bg-[#002D62] hover:bg-[#001f44] text-white text-xs font-bold transition shadow-xs disabled:opacity-50 cursor-pointer flex items-center gap-1.5"
              >
                <CreditCard size={13} />
                <span>{isSubmitting ? 'Submitting to Database...' : 'Confirm & Proceed to Payment'}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </ModalPortal>
  );
}
