import { useRef, useCallback } from 'react';

const SILENCE_RMS_THRESHOLD = 0.015;
const SILENCE_CHECK_INTERVAL_MS = 100;
const MIN_RECORDING_BEFORE_SILENCE_MS = 500;

/**
 * Auto-stop helper for hands-free ("auto") mode. Watches the mic stream's RMS level via an
 * AnalyserNode and fires `onSilence` once the user has been quiet for `silenceTimeoutMs`
 * (after a short minimum recording window). Walkie/hold modes skip this — the user controls stop.
 */
export function useSilenceDetector() {
  const ctxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const lastSpeechAtRef = useRef<number>(0);
  const startedAtRef = useRef<number>(0);

  const stop = useCallback(() => {
    if (intervalRef.current !== null) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    analyserRef.current = null;
    ctxRef.current?.close().catch(() => {});
    ctxRef.current = null;
  }, []);

  const start = useCallback(
    (stream: MediaStream, silenceTimeoutMs: number, onSilence: () => void) => {
      const ctx = new AudioContext();
      ctxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      analyserRef.current = analyser;

      const data = new Float32Array(analyser.fftSize);
      startedAtRef.current = Date.now();
      lastSpeechAtRef.current = Date.now();

      intervalRef.current = setInterval(() => {
        const an = analyserRef.current;
        if (!an) return;

        an.getFloatTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i] * data[i];
        const rms = Math.sqrt(sum / data.length);

        if (rms > SILENCE_RMS_THRESHOLD) {
          lastSpeechAtRef.current = Date.now();
        }

        const elapsed = Date.now() - startedAtRef.current;
        const silenceDuration = Date.now() - lastSpeechAtRef.current;

        if (elapsed > MIN_RECORDING_BEFORE_SILENCE_MS && silenceDuration >= silenceTimeoutMs) {
          onSilence();
        }
      }, SILENCE_CHECK_INTERVAL_MS);
    },
    [],
  );

  return { start, stop };
}
