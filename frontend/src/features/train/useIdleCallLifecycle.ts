import { useEffect, useRef } from 'react';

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
//
// Two live signals feed in, and they are deliberately *not* the same thing (E7):
//
//   repSpeaking      — the mic is open. That is rep activity: it resets the clock every tick, so a rep
//                      who talks for one continuous minute is never interrupted. The original bug was
//                      sampling this on its edge, which recorded activity once, when recording started.
//                      Bounded by `maxOpenMicMs`: in `walkie` mode the mic stays open until a second
//                      tap, so a rep who walked away held the clock — and their HD channel — forever.
//                      Past the ceiling an open mic stops counting and the call ends the normal way.
//   prospectSpeaking — the prospect's audio is playing. That only *suppresses* a nudge; it must never
//                      reset the clock. Treating it as activity would loop forever: the nudge plays its
//                      own audio, which would re-arm the nudge, and the hangup would never fire.

export interface IdleLifecycleConfig {
  nudgeMs: number;
  hangupMs: number;
  /** Ceiling on how long one continuously open mic may hold the clock. 0 disables the bound. */
  maxOpenMicMs: number;
  nudgeText: string;
  signOffText: string;
}

const TICK_MS = 1_000;

export function useIdleCallLifecycle(args: {
  // null until the call has a reservation, or when the lane opts out (Realtime handles its own silence).
  config: IdleLifecycleConfig | null;
  active: boolean;
  // Both are required rather than optional: a call site that forgets one would silently reintroduce
  // the edge-sampling bug this replaced.
  repSpeaking: boolean;
  prospectSpeaking: boolean;
  onNudge: (text: string) => void;
  onHangup: (text: string) => void;
}): void {
  const { config, active, repSpeaking, prospectSpeaking, onNudge, onHangup } = args;

  const lastRepActivityRef = useRef(Date.now());
  const nudgedRef = useRef(false);
  const hungUpRef = useRef(false);
  // When the mic last went from closed to open. Null while it is closed.
  const micOpenedAtRef = useRef<number | null>(null);
  // Callbacks and live signals are read through refs so a re-render never restarts the clock
  // mid-silence — the effect below re-seeds it whenever its deps change.
  const onNudgeRef = useRef(onNudge);
  const onHangupRef = useRef(onHangup);
  const repSpeakingRef = useRef(repSpeaking);
  const prospectSpeakingRef = useRef(prospectSpeaking);
  onNudgeRef.current = onNudge;
  onHangupRef.current = onHangup;
  repSpeakingRef.current = repSpeaking;
  prospectSpeakingRef.current = prospectSpeaking;

  useEffect(() => {
    if (!config || !active) return;

    // A call that just went active starts its silence window now, not from whenever this hook mounted.
    lastRepActivityRef.current = Date.now();
    nudgedRef.current = false;
    hungUpRef.current = false;
    micOpenedAtRef.current = null;

    const timer = setInterval(() => {
      if (hungUpRef.current) return;
      const now = Date.now();

      // An open mic is rep activity, sampled every tick rather than on its edge — but only up to
      // `maxOpenMicMs`. Beyond it the mic being open is no longer evidence anyone is there.
      if (repSpeakingRef.current) {
        micOpenedAtRef.current ??= now;
        const openMs = now - micOpenedAtRef.current;
        if (config.maxOpenMicMs <= 0 || openMs < config.maxOpenMicMs) {
          lastRepActivityRef.current = now;
          nudgedRef.current = false;
          return;
        }
        // Past the ceiling: fall through and let the silence clock run, measured from the moment the
        // mic stopped counting rather than from when it opened.
      } else {
        micOpenedAtRef.current = null;
      }
      // Prospect audio only defers: the deadline keeps running underneath, so a pending nudge or
      // hangup fires on the first tick after playback ends.
      if (prospectSpeakingRef.current) return;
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
}
