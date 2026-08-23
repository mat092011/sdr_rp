import { useEffect, useState } from 'react';
import {
  deriveConnectionState,
  type ConnectionState,
  type RealtimePhase,
} from './connectionState';

/**
 * Subscribes to the browser's own network state and folds it into `deriveConnectionState`.
 *
 * Split from the pure function so the derivation stays testable without a DOM: everything
 * interesting is in `connectionState.ts`, and this is the one line of it that needs a listener.
 *
 * `navigator.onLine` is famously optimistic — it reports "online" for a machine attached to a
 * network with no route out. That is fine for what it is used for here: `false` is treated as
 * proof the line is dead, `true` is not treated as proof of anything, and the heartbeat is what
 * actually establishes that the gateway is reachable.
 */
export function useConnectionState(input: {
  starting: boolean;
  heartbeatFailures: number;
  realtime: RealtimePhase | null;
  turnFailed: boolean;
}): ConnectionState {
  const [online, setOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine,
  );

  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, []);

  return deriveConnectionState({ ...input, online });
}
