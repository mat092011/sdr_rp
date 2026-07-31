import { useEffect } from 'react';
import { trainSessionApi } from '../../api/gateway';
import type { CallState } from './useCallSession';

// Phase E — keep the call's reserved HD-audio channel alive.
//
// The gateway counts a channel as free once it has not been heard from for AI_HD_CHANNEL_TTL_MS (90 s),
// which is what reclaims channels from tabs that crashed or were closed without ending the call. A live
// call therefore has to check in; 30 s gives three attempts inside the TTL. A failed beat is deliberately
// silent — the worst case is an early reclaim, and the call keeps working on its pinned engine either way.

const HEARTBEAT_MS = 30_000;

export function useCallHeartbeat(callSessionId: string | undefined, state: CallState): void {
  useEffect(() => {
    if (!callSessionId) return;
    if (state !== 'active' && state !== 'processing') return;

    const beat = () => {
      void trainSessionApi.heartbeat(callSessionId).catch(() => {});
    };

    const timer = setInterval(beat, HEARTBEAT_MS);
    return () => clearInterval(timer);
  }, [callSessionId, state]);
}
