import { useEffect, useRef } from 'react';
import { trainSessionApi } from '../../api/gateway';
import type { CallState } from './useCallSession';

// Give the call back when the tab goes away mid-conversation.
//
// Nothing did this before: closing a tab never reached /ai/call-session/complete, so the row stayed
// 'active' forever and the reserved HD channel waited out its 90 s TTL while other reps queued
// behind it. It is also why per-call telemetry is unmeasurable — 1146 call turns produced 4
// completions in 30 days (E10), because the ordinary way to end a practice call is to close the tab.
//
// `pagehide` rather than `beforeunload`: mobile Safari frequently never fires the latter, and a
// phone tab is exactly the case this exists for.
//
// **Not `visibilitychange`.** It is the more reliable signal on mobile and the usual advice for
// beacons, but it also fires when a rep merely switches tabs — and unlike sending an analytics
// event, releasing here ends a call that is still going. The cost of missing a release is a channel
// held for 90 s; the cost of a false one is a conversation cut off mid-sentence.
//
// A tab killed by the OS fires nothing at all. That is what the server-side TTL and the hourly sweep
// remain for: this makes the common case immediate, not the rare case impossible.

export function useReleaseOnUnload(
  callSessionId: string | undefined,
  state: CallState,
  usage?: { durationMs?: number; mode?: 'http'; bargeInCount?: number },
): void {
  // Read through a ref so a changing usage object never re-registers the listener.
  const usageRef = useRef(usage);
  usageRef.current = usage;

  const releasedRef = useRef(false);

  useEffect(() => {
    if (!callSessionId) return;
    if (state !== 'active' && state !== 'processing') return;

    releasedRef.current = false;

    const release = () => {
      if (releasedRef.current) return;
      releasedRef.current = true;
      trainSessionApi.releaseSessionOnUnload(usageRef.current, callSessionId);
    };

    // Restored from the back/forward cache: the release already went out, but this page is live
    // again, so let it release once more if it leaves again.
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) releasedRef.current = false;
    };

    window.addEventListener('pagehide', release);
    window.addEventListener('pageshow', onPageShow);

    return () => {
      window.removeEventListener('pagehide', release);
      window.removeEventListener('pageshow', onPageShow);
    };
  }, [callSessionId, state]);
}
