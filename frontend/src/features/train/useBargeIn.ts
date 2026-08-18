import { useRef, useState, useCallback } from 'react';

interface BargeInOptions {
  thresholdRms: number;
  consecutiveFrames: number;
}

const DEFAULTS: BargeInOptions = {
  // Higher bar so background noise doesn't trigger: louder (RMS) + sustained longer
  // (~6 frames ≈ 100ms of continuous sound above threshold).
  thresholdRms: 0.06,
  consecutiveFrames: 6,
};

/**
 * Watches the mic for the rep starting to talk, and reports *when* — not *whether audio exists*.
 *
 * It monitors the recorder's own persistent stream rather than opening a second one. The audio it
 * hears is already being captured by the time this fires, so the frames it spends deciding are no
 * longer frames of lost speech (see `useAudioRecorder.armRecording`). That is also why nothing here
 * stops any track: the stream belongs to the call, and stopping it would end the microphone for
 * every remaining turn.
 */
export function useBargeIn(
  onBargeIn: () => void,
  options?: Partial<BargeInOptions>,
) {
  const opts = { ...DEFAULTS, ...options };
  const [isMonitoring, setIsMonitoring] = useState(false);

  // Keep callback in ref so stale closures don't fire old handler
  const onBargeInRef = useRef(onBargeIn);
  onBargeInRef.current = onBargeIn;

  const rafRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const consecutiveRef = useRef(0);
  const firedRef = useRef(false);
  const isMonitoringRef = useRef(false);

  const stopMonitoring = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    analyserRef.current = null;
    audioCtxRef.current?.close().catch(() => {});
    audioCtxRef.current = null;
    consecutiveRef.current = 0;
    firedRef.current = false;
    isMonitoringRef.current = false;
    setIsMonitoring(false);
  }, []);

  const startMonitoring = useCallback(
    (stream: MediaStream) => {
      if (isMonitoringRef.current) return;

      try {
        const ctx = new AudioContext();
        audioCtxRef.current = ctx;

        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        analyserRef.current = analyser;

        const bufferLength = analyser.fftSize;
        const dataArray = new Float32Array(bufferLength);
        firedRef.current = false;
        consecutiveRef.current = 0;
        isMonitoringRef.current = true;
        setIsMonitoring(true);

        const loop = () => {
          if (!analyserRef.current || firedRef.current) return;

          analyserRef.current.getFloatTimeDomainData(dataArray);

          let sum = 0;
          for (let i = 0; i < bufferLength; i++) {
            sum += dataArray[i] * dataArray[i];
          }
          const rms = Math.sqrt(sum / bufferLength);

          if (rms > opts.thresholdRms) {
            consecutiveRef.current++;
            if (consecutiveRef.current >= opts.consecutiveFrames) {
              firedRef.current = true;
              stopMonitoring();
              onBargeInRef.current();
              return;
            }
          } else {
            consecutiveRef.current = 0;
          }

          rafRef.current = requestAnimationFrame(loop);
        };

        rafRef.current = requestAnimationFrame(loop);
      } catch {
        // No AudioContext (or a dead stream) — barge-in simply never fires.
      }
    },
    [opts.thresholdRms, opts.consecutiveFrames, stopMonitoring],
  );

  return { startMonitoring, stopMonitoring, isMonitoring };
}
