import { useEffect, useRef } from 'react';
import type { CallState } from './useCallSession';
import type { useBargeIn } from './useBargeIn';

interface BargeInControllerArgs {
  inputMode: 'auto' | 'walkie' | 'hold';
  sessionState: CallState;
  isRecording: boolean;
  isProcessing: boolean;
  isPlaying: boolean;
  bargeIn: ReturnType<typeof useBargeIn>;
  /** Starts capturing and resolves the stream barge-in should listen to. */
  armRecording: () => Promise<MediaStream | null>;
  disarmRecording: () => void;
}

/**
 * Owns the rep's half of the turn in hands-free mode: capture is armed only when it's safe — auto
 * mode, the call is active-idle, nothing is recording/processing, and the prospect's TTS has
 * finished (otherwise the mic hears the speaker output and the AI transcribes itself). Any other
 * state disarms it.
 *
 * Arming starts the recorder *and* the barge-in monitor over the same stream, in that order. The
 * recorder is what preserves the onset of the reply; barge-in only decides when the rep began.
 */
export function useBargeInController({
  inputMode,
  sessionState,
  isRecording,
  isProcessing,
  isPlaying,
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
    inputMode === 'auto' &&
    sessionState === 'active' &&
    !isRecording &&
    !isProcessing &&
    !isPlaying;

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
