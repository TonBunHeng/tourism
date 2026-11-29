import { ROOT_API_URL } from '../services/api';

const STAMP_TO_EVENTS = {
  bookings: ['booking_updated'],
  owner_bookings: ['booking_updated'],
  user_bookings: ['booking_updated'],
  reviews: ['review_updated'],
  businesses: ['business_updated'],
  places: ['place_updated'],
  tours: ['tour_updated'],
  guides: ['guide_updated'],
  events: ['event_updated'],
  categories: ['category_updated'],
  provinces: ['province_updated'],
  galleries: ['gallery_updated'],
  favorites: ['favorite_updated'],
  trips: ['trip_updated'],
  users: ['user_updated', 'guide_updated'],
  user_self: ['user_updated'],
  payments: ['payment_updated'],
  payouts: ['payout_updated'],
  refunds: ['refund_updated'],
  commissions: ['commission_updated'],
  deletion_requests: ['deletion_request_updated'],
  settings: ['settings_updated'],
  support: ['support_updated'],
  notifications: ['notification_received'],
  achievements: ['achievement_updated'],
};

function inferEventsFromUrl(url = '') {
  const path = String(url).toLowerCase();
  const events = new Set(['data_updated']);

  if (path.includes('booking')) events.add('booking_updated');
  if (path.includes('review')) events.add('review_updated');
  if (path.includes('business') || path.includes('service') || path.includes('promotion') || path.includes('hours') || path.includes('staff') || path.includes('image')) {
    events.add('business_updated');
  }
  if (path.includes('place')) events.add('place_updated');
  if (path.includes('tour')) events.add('tour_updated');
  if (path.includes('guide')) events.add('guide_updated');
  if (path.includes('event')) events.add('event_updated');
  if (path.includes('categor')) events.add('category_updated');
  if (path.includes('province')) events.add('province_updated');
  if (path.includes('galler')) events.add('gallery_updated');
  if (path.includes('favorite')) events.add('favorite_updated');
  if (path.includes('trip')) events.add('trip_updated');
  if (path.includes('user') || path.includes('profile')) events.add('user_updated');
  if (path.includes('payment')) {
    events.add('payment_updated');
    events.add('booking_updated');
  }
  if (path.includes('payout')) events.add('payout_updated');
  if (path.includes('refund')) {
    events.add('refund_updated');
    events.add('booking_updated');
  }
  if (path.includes('achievement')) events.add('achievement_updated');
  if (path.includes('setting')) events.add('settings_updated');
  if (path.includes('support')) events.add('support_updated');
  if (path.includes('notification')) events.add('notification_received');

  return Array.from(events);
}

/**
 * High-performance, multi-device Real-Time Sync Hub for AngkorVerses.
 * Uses:
 * 1. Fast background pulse polling against /api/sync/pulse (every 3.5s on active tab)
 * 2. Cross-tab BroadcastChannel & localStorage sync
 * 3. Immediate sync on window focus, visibility change, and local API mutations
 * 4. In-memory event bus for instant optimistic updates
 */
class RealtimeHub {
  constructor() {
    this.listeners = new Map();
    this.channel = null;
    this.pulseTimer = null;
    this.isPolling = false;
    this.hasInitialized = false;
    this.lastToken = null;
    this.lastStamps = {};
    this.lastState = {
      unread: null,
      bookingTime: null,
      ownerBookingTime: null,
      userBookingTime: null,
      reviewTime: null,
      businessTime: null,
    };

    if (typeof window !== 'undefined') {
      try {
        if ('BroadcastChannel' in window) {
          this.channel = new BroadcastChannel('angkorverses_realtime_hub');
          this.channel.onmessage = (event) => {
            const { type, data } = event.data || {};
            if (type) {
              this._dispatchLocal(type, data);
            }
          };
        }
      } catch (err) {
        console.warn('BroadcastChannel not supported, using fallback:', err);
      }

      window.addEventListener('storage', (e) => {
        if (e.key === 'angkorverses_realtime_event' && e.newValue) {
          try {
            const { type, data } = JSON.parse(e.newValue);
            if (type) {
              this._dispatchLocal(type, data);
            }
          } catch {
            // Ignore parse errors
          }
        }
      });

      window.addEventListener('angkorverses:api-mutated', (e) => {
        const url = e?.detail?.url || '';
        const events = inferEventsFromUrl(url);
        events.forEach((evt) => {
          this.emit(evt, { source: 'mutation', url });
        });
        setTimeout(() => this.checkPulse(), 300);
      });

      const handleActive = () => {
        if (!document.hidden) {
          this.checkPulse();
        }
      };
      window.addEventListener('focus', handleActive);
      document.addEventListener('visibilitychange', handleActive);

      this.startPulse(3500);
    }
  }

  startPulse(intervalMs = 3500) {
    if (this.pulseTimer) clearInterval(this.pulseTimer);
    this.pulseTimer = setInterval(() => {
      if (typeof document !== 'undefined' && !document.hidden) {
        this.checkPulse();
      }
    }, intervalMs);
  }

  async checkPulse() {
    if (this.isPolling) return;
    this.isPolling = true;

    try {
      const pulseUrl = `${ROOT_API_URL}/sync/pulse`;
      const token = localStorage.getItem('auth_token') || localStorage.getItem('token') || '';
      if (token !== this.lastToken) {
        this.lastToken = token;
        this.hasInitialized = false;
        this.lastStamps = {};
      }

      const headers = { Accept: 'application/json' };
      if (token && token !== 'undefined' && token !== 'null') {
        headers.Authorization = `Bearer ${token}`;
      }

      const res = await fetch(pulseUrl, {
        method: 'GET',
        headers,
        cache: 'no-store',
      });

      if (!res.ok) return;
      const json = await res.json();
      if (!json?.success) return;

      const {
        unread_notifications,
        latest_booking_time,
        owner_latest_booking_time,
        user_latest_booking_time,
        latest_review_time,
        latest_business_time,
        stamps = {},
      } = json;

      if (!this.hasInitialized) {
        this.hasInitialized = true;
        this.lastStamps = { ...stamps };
        this.lastState = {
          unread: unread_notifications,
          bookingTime: latest_booking_time ?? null,
          ownerBookingTime: owner_latest_booking_time ?? null,
          userBookingTime: user_latest_booking_time ?? null,
          reviewTime: latest_review_time ?? null,
          businessTime: latest_business_time ?? null,
        };
        return;
      }

      const changedEvents = new Set();
      let notificationPayload = null;

      Object.entries(stamps).forEach(([key, stampVal]) => {
        if (stampVal === null || stampVal === undefined) return;
        const prev = this.lastStamps[key];
        if (prev !== undefined && prev !== stampVal) {
          const mapped = STAMP_TO_EVENTS[key];
          if (mapped) {
            mapped.forEach((evt) => changedEvents.add(evt));
          }
        }
        this.lastStamps[key] = stampVal;
      });

      const bookingChanged =
        (latest_booking_time && latest_booking_time !== this.lastState.bookingTime) ||
        (owner_latest_booking_time && owner_latest_booking_time !== this.lastState.ownerBookingTime) ||
        (user_latest_booking_time && user_latest_booking_time !== this.lastState.userBookingTime);

      if (bookingChanged) {
        this.lastState.bookingTime = latest_booking_time;
        this.lastState.ownerBookingTime = owner_latest_booking_time;
        this.lastState.userBookingTime = user_latest_booking_time;
        changedEvents.add('booking_updated');
      }

      if (latest_review_time && latest_review_time !== this.lastState.reviewTime) {
        this.lastState.reviewTime = latest_review_time;
        changedEvents.add('review_updated');
      }

      if (latest_business_time && latest_business_time !== this.lastState.businessTime) {
        this.lastState.businessTime = latest_business_time;
        changedEvents.add('business_updated');
      }

      if (typeof unread_notifications === 'number' && unread_notifications !== this.lastState.unread) {
        const prev = this.lastState.unread;
        this.lastState.unread = unread_notifications;
        changedEvents.add('notification_received');
        notificationPayload = {
          unreadCount: unread_notifications,
          isNew: unread_notifications > (prev || 0),
          source: 'pulse',
        };
      }

      if (changedEvents.size > 0) {
        changedEvents.add('data_updated');
        changedEvents.forEach((evt) => {
          this._dispatchLocal(
            evt,
            evt === 'notification_received' && notificationPayload
              ? notificationPayload
              : { source: 'pulse' }
          );
        });
      }
    } catch {
      // Silent catch for network hiccups
    } finally {
      this.isPolling = false;
    }
  }

  subscribe(event, callback) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event).add(callback);

    return () => {
      const set = this.listeners.get(event);
      if (set) {
        set.delete(callback);
        if (set.size === 0) {
          this.listeners.delete(event);
        }
      }
    };
  }

  _dispatchLocal(event, data) {
    const callbacks = this.listeners.get(event);
    if (callbacks) {
      callbacks.forEach((cb) => {
        try {
          cb(data);
        } catch (err) {
          console.error(`Error in realtime listener for ${event}:`, err);
        }
      });
    }

    const wildcard = this.listeners.get('*');
    if (wildcard) {
      wildcard.forEach((cb) => {
        try {
          cb({ event, data });
        } catch (err) {
          console.error('Error in wildcard listener:', err);
        }
      });
    }
  }

  emit(event, data = {}) {
    this._dispatchLocal(event, data);

    if (this.channel) {
      try {
        this.channel.postMessage({ type: event, data });
      } catch {
        // Ignore broadcast errors
      }
    }

    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(
          'angkorverses_realtime_event',
          JSON.stringify({ type: event, data, _t: Date.now() })
        );
      } catch {
        // Ignore storage errors
      }
    }
  }
}

export const realtimeHub = new RealtimeHub();
export default realtimeHub;
