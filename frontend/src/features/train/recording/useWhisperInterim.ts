import { useRef, useCallback } from 'react';

interface WhisperInterimOptions {
  // Build a blob from the audio captured so far (null = nothing to transcribe yet).
  buildBlob: () => Blob | null;
  // Server-side transcription of the growing blob.
  transcribe: (blob: Blob) => Promise<string>;
  // Skip this tick if Web Speech is already producing results.
  isSpeechWorking: () => boolean;
  // Skip / discard if the recorder is no longer active.
  isActive: () => boolean;
  // Push live-ish interim text to the UI.
  onText: (text: string) => void;
  interimMs: number;
}

/**
 * Live-ish transcription fallback used when Web Speech yields nothing (network-blocked /
 * unsupported). Every `interimMs` it transcribes the growing audio via Whisper for DISPLAY
 * only — the accurate final transcript is produced on submit. A busy flag prevents
 * overlapping requests; it suppresses itself whenever Web Speech is working.
 */
export function useWhisperInterim() {
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const busyRef = useRef<boolean>(false);

  const stop = useCallback(() => {
    if (intervalRef.current !== null) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    busyRef.current = false;
  }, []);

  const start = useCallback(
    ({ buildBlob, transcribe, isSpeechWorking, isActive, onText, interimMs }: WhisperInterimOptions) => {
      intervalRef.current = setInterval(() => {
        if (isSpeechWorking() || busyRef.current) return;
        if (!isActive()) return;
        const blob = buildBlob();
        if (!blob) return;
        busyRef.current = true;
        void transcribe(blob)
          .then((text) => {
            if (text && !isSpeechWorking() && isActive()) onText(text);
          })
          .catch(() => {
            /* drop this tick */
          })
          .finally(() => {
            busyRef.current = false;
          });
      }, interimMs);
    },
    [],
  );

  return { start, stop };
}
