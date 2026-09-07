import { useEffect, useRef } from 'react';
import type { CallState } from './useCallSession';
import type { useBargeIn } from './useBargeIn';

interface BargeInControllerArgs {
  /**
   * Whether this lane is the one that arms captures. False for Realtime, where the model listens to
   * the peer connection continuously and a second recorder would be a second microphone on the same
   * voice. It was `inputMode` until 2026-09-06; with `auto` the only mode left, a three-value union
   * whose other two values were passed purely to mean "off" was a worse spelling of a boolean.
   */
  handsFree: boolean;
  sessionState: CallState;
  isRecording: boolean;
  isProcessing: boolean;
  isPlaying: boolean;
  /** The rep has switched their mic off. Nothing to capture, so nothing is armed. */
  muted: boolean;
  bargeIn: ReturnType<typeof useBargeIn>;
  /** Starts capturing and resolves the stream barge-in should listen to. */
  armRecording: () => Promise<MediaStream | null>;
  disarmRecording: () => void;
}

/**
 * Owns the rep's half of the turn in hands-free mode: capture is armed only when it's safe — this
 * lane arms at all, the call is active-idle, nothing is recording/processing, the prospect's TTS has
 * finished (otherwise the mic hears the speaker output and the AI transcribes itself), and the rep
 * has not muted. Any other state disarms it.
 *
 * Mute is in that list rather than left to the track's `enabled` flag alone. A disabled track does
 * produce silence, so nothing would be transcribed either way — but the capture would still be
 * running, the barge-in monitor would still be spending a frame loop on it, and an armed recorder
 * over a muted mic is a state whose only possible output is an empty turn.
 *
 * Arming starts the recorder *and* the barge-in monitor over the same stream, in that order. The
 * recorder is what preserves the onset of the reply; barge-in only decides when the rep began.
 */
export function useBargeInController({
  handsFree,
  sessionState,
  isRecording,
  isProcessing,
  isPlaying,
  muted,
  bargeIn,
  armRecording,
  disarmRecording,
}: BargeInControllerArgs) {
  // Everything the effect calls goes through a ref, because the effect must depend on `shouldArm`
  // and nothing else. `armRecording` takes a new identity whenever the STT stream re-renders, and
  // re-running this effect on that would restart the capture — discarding the pre-roll it exists to
  // collect, which is the whole point of arming early.
  const armRef = useRef(armRecording);
  armRef.current = armRecording;
  const disarmRef = useRef(disarmRecording);
  disarmRef.current = disarmRecording;
  const bargeInRef = useRef(bargeIn);
  bargeInRef.current = bargeIn;

  const shouldArm =
    handsFree &&
    sessionState === 'active' &&
    !isRecording &&
    !isProcessing &&
    !isPlaying &&
    !muted;

  useEffect(() => {
    if (!shouldArm) {
      bargeInRef.current.stopMonitoring();
      disarmRef.current();
      return;
    }

    let cancelled = false;
    void armRef.current().then((stream) => {
      // The turn may have moved on while getUserMedia resolved — a mic prompt on the first turn
      // takes long enough for the prospect to start speaking again.
      if (cancelled || !stream) return;
      bargeInRef.current.startMonitoring(stream);
    });

    return () => {
      cancelled = true;
    };
  }, [shouldArm]);
}
