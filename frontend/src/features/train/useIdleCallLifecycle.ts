import { useCallback, useEffect, useRef } from 'react';

// Phase E — designed silence.
//
// When the rep stops talking the call does not just sit there: the prospect checks in ("Hello? Are you
// still there?") and, if nothing comes back, signs off and hangs up. That is both better roleplay — a real
// buyer does not wait forever — and what stops an abandoned tab from holding an HD-audio channel until the
// server's TTL reclaims it.
//
// The clock measures **rep** silence: only the rep speaking resets it. A prospect turn deliberately does
// not, or a talkative prospect could keep a dead call alive indefinitely. The nudge does not reset it
// either, so the hangup deadline is measured from the same moment throughout.

export interface IdleLifecycleConfig {
  nudgeMs: number;
  hangupMs: number;
  nudgeText: string;
  signOffText: string;
}

const TICK_MS = 1_000;

export function useIdleCallLifecycle(args: {
  // null until the call has a reservation, or when the lane opts out (Realtime handles its own silence).
  config: IdleLifecycleConfig | null;
  active: boolean;
  onNudge: (text: string) => void;
  onHangup: (text: string) => void;
}): { noteRepActivity: () => void } {
  const { config, active, onNudge, onHangup } = args;

  const lastRepActivityRef = useRef(Date.now());
  const nudgedRef = useRef(false);
  const hungUpRef = useRef(false);
  // Callbacks are read through refs so a re-render never restarts the clock mid-silence.
  const onNudgeRef = useRef(onNudge);
  const onHangupRef = useRef(onHangup);
  onNudgeRef.current = onNudge;
  onHangupRef.current = onHangup;

  const noteRepActivity = useCallback(() => {
    lastRepActivityRef.current = Date.now();
    nudgedRef.current = false;
  }, []);

  useEffect(() => {
    if (!config || !active) return;

    // A call that just went active starts its silence window now, not from whenever this hook mounted.
    lastRepActivityRef.current = Date.now();
    nudgedRef.current = false;
    hungUpRef.current = false;

    const timer = setInterval(() => {
      if (hungUpRef.current) return;
      const silentMs = Date.now() - lastRepActivityRef.current;

      if (config.hangupMs > 0 && silentMs >= config.hangupMs) {
        hungUpRef.current = true;
        onHangupRef.current(config.signOffText);
        return;
      }
      if (!nudgedRef.current && config.nudgeMs > 0 && silentMs >= config.nudgeMs) {
        nudgedRef.current = true;
        onNudgeRef.current(config.nudgeText);
      }
    }, TICK_MS);

    return () => clearInterval(timer);
  }, [config, active]);

  return { noteRepActivity };
}
