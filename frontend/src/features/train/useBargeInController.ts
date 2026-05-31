import { useEffect } from 'react';
import type { CallState } from './useCallSession';
import type { useBargeIn } from './useBargeIn';

interface BargeInControllerArgs {
  inputMode: 'auto' | 'walkie' | 'hold';
  sessionState: CallState;
  isRecording: boolean;
  isProcessing: boolean;
  isPlaying: boolean;
  bargeIn: ReturnType<typeof useBargeIn>;
}

/**
 * Arms hands-free barge-in monitoring only when it's safe: auto mode, the call is active-idle,
 * nothing is recording/processing, and the prospect's TTS has finished (otherwise the mic hears
 * the speaker output and the AI transcribes itself). Any other state disarms it.
 */
export function useBargeInController({
  inputMode,
  sessionState,
  isRecording,
  isProcessing,
  isPlaying,
  bargeIn,
}: BargeInControllerArgs) {
  const shouldArm =
    inputMode === 'auto' &&
    sessionState === 'active' &&
    !isRecording &&
    !isProcessing &&
    !isPlaying;

  useEffect(() => {
    if (shouldArm) {
      void bargeIn.startMonitoring();
    } else {
      bargeIn.stopMonitoring();
    }
    // bargeIn methods are stable (useCallback); shouldArm captures all real inputs.
  }, [shouldArm, bargeIn]);
}
