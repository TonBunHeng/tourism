import { useEffect, useRef } from 'react';
import realtimeHub from '../utils/realtimeHub';
import { clearApiGetCache } from '../services/api';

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
        clearApiGetCache();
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
