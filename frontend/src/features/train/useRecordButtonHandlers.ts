import { useCallback } from 'react';
import type { useBargeIn } from './useBargeIn';

interface RecordButtonHandlerArgs {
  inputMode: 'auto' | 'walkie' | 'hold';
  isRecording: boolean;
  bargeIn: ReturnType<typeof useBargeIn>;
  startRecording: () => void | Promise<void>;
  stopRecording: () => void;
}

/**
 * Pointer handlers for the record button, branching on input mode:
 *  - auto:   button is inert (barge-in drives recording).
 *  - walkie: tap to start / tap to stop.
 *  - hold:   push-to-talk (press to start, release to stop).
 * Manual modes release the barge-in mic first so SpeechRecognition captures cleanly.
 */
export function useRecordButtonHandlers({
  inputMode,
  isRecording,
  bargeIn,
  startRecording,
  stopRecording,
}: RecordButtonHandlerArgs) {
  const onPointerDown = useCallback(() => {
    if (inputMode === 'auto') return;

    if (inputMode === 'walkie') {
      if (isRecording) {
        stopRecording();
      } else {
        bargeIn.stopMonitoring();
        void startRecording();
      }
      return;
    }

    // hold (push-to-talk)
    bargeIn.stopMonitoring();
    void startRecording();
  }, [inputMode, isRecording, bargeIn, startRecording, stopRecording]);

  const onPointerUp = useCallback(() => {
    // Release stops only in hold mode; walkie waits for next tap.
    if (inputMode === 'hold' && isRecording) stopRecording();
  }, [inputMode, isRecording, stopRecording]);

  return { onPointerDown, onPointerUp };
}
