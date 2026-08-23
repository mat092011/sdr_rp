import { useEffect, useRef, useState } from 'react';
import { trainSessionApi } from '../../api/gateway';
import type { CallState } from './useCallSession';

// Phase E — keep the call's reserved HD-audio channel alive.
//
// The gateway counts a channel as free once it has not been heard from for AI_HD_CHANNEL_TTL_MS (90 s),
// which is what reclaims channels from tabs that crashed or were closed without ending the call. A live
// call therefore has to check in; 30 s gives three attempts inside the TTL.
//
// Phase 4 gives the beat a second job. Its failures used to vanish into `.catch(() => {})` — the
// comment below said a failed beat costs at most an early reclaim, which is true of the *channel*
// and quietly false of the call: the same failure is the only regular evidence the page has that
// the gateway is still there. It is now the load-bearing signal behind `connecting | live |
// degraded | lost` (§2.4 item 5). Still non-throwing and still silent in itself; what changed is
// that the count is reported instead of dropped.

const HEARTBEAT_MS = 30_000;

export function useCallHeartbeat(callSessionId: string | undefined, state: CallState): number {
  const [failures, setFailures] = useState(0);
  // Read inside the interval callback, which is created once per effect run; without the ref a
  // beat would compare against the count as it was when the interval was scheduled.
  const failuresRef = useRef(0);
  failuresRef.current = failures;

  useEffect(() => {
    if (!callSessionId) return;
    if (state !== 'active' && state !== 'processing') return;

    let cancelled = false;
    const beat = () => {
      trainSessionApi
        .heartbeat(callSessionId)
        .then(() => {
          // A single success clears the run. The question the state answers is "is the gateway
          // there *now*", not "has it ever been flaky".
          if (!cancelled && failuresRef.current !== 0) setFailures(0);
        })
        .catch(() => {
          if (!cancelled) setFailures((n) => n + 1);
        });
    };

    const timer = setInterval(beat, HEARTBEAT_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [callSessionId, state]);

  // A new call starts from a clean slate, so a previous call's failures cannot follow it in.
  useEffect(() => {
    setFailures(0);
  }, [callSessionId]);

  return failures;
}
