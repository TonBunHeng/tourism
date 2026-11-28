import { useEffect, useRef } from 'react';
import realtimeHub from '../utils/realtimeHub';

/**
 * Custom hook that triggers a refresh function:
 * 1. Immediately when any of the specified realtimeHub events are fired (locally, cross-tab, or via server pulse).
 * 2. Immediately when the browser tab gains focus or becomes visible.
 * 3. At an optional fallback interval while the tab is active/visible.
 *
 * @param {Function} refreshFn - The callback to execute (should perform a silent background refetch)
 * @param {number} intervalMs - Fallback polling interval in ms (default 15000ms; 0 disables timer)
 * @param {Array<string>} eventNames - Array of event names to listen for (e.g. ['booking_updated'])
 * @param {boolean} enabled - Whether realtime sync is active (default true)
 */
export function useRealtimeSync(refreshFn, intervalMs = 15000, eventNames = [], enabled = true) {
  const refreshRef = useRef(refreshFn);
  refreshRef.current = refreshFn;
  const lastRunAtRef = useRef(0);

  useEffect(() => {
    if (!enabled) return;

    let timer = null;

    const executeRefresh = (force = false) => {
      if (typeof document !== 'undefined' && document.hidden) {
        return;
      }
      const now = Date.now();
      if (!force && now - lastRunAtRef.current < 350) {
        return;
      }
      lastRunAtRef.current = now;

      try {
        refreshRef.current?.();
      } catch (err) {
        console.warn('Realtime refresh error:', err);
      }
    };

    if (intervalMs > 0) {
      timer = setInterval(() => executeRefresh(false), intervalMs);
    }

    const eventsToWatch = eventNames && eventNames.length > 0 ? eventNames : ['data_updated'];
    const unsubscribes = eventsToWatch.map((name) => {
      return realtimeHub.subscribe(name, () => {
        executeRefresh(false);
      });
    });

    const handleVisibilityOrFocus = () => {
      if (typeof document !== 'undefined' && !document.hidden) {
        executeRefresh(false);
      }
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      if (timer) clearInterval(timer);
      unsubscribes.forEach((unsub) => unsub());
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [intervalMs, enabled, JSON.stringify(eventNames)]);
}

export default useRealtimeSync;
