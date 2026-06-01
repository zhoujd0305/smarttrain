import { useRef, useCallback } from 'react';
import { presenceApi } from './presenceApi';

const HEARTBEAT_INTERVAL_MS = 30000;

export function usePresenceHeartbeat() {
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const startHeartbeat = useCallback((sessionId: string, onResponse?: (resp: any) => void) => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
    }

    intervalRef.current = setInterval(async () => {
      try {
        const resp = await presenceApi.heartbeat({
          sessionId,
          timestamp: Date.now(),
          pageVisible: !document.hidden,
          pageFocused: document.hasFocus(),
        });
        onResponse?.(resp);
      } catch (err) {
        console.error('[Heartbeat] Failed:', err);
      }
    }, HEARTBEAT_INTERVAL_MS);
  }, []);

  const stopHeartbeat = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }, []);

  return { startHeartbeat, stopHeartbeat };
}
