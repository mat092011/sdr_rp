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
  const streamRef = useRef<MediaStream | null>(null);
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
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    analyserRef.current = null;
    audioCtxRef.current?.close().catch(() => {});
    audioCtxRef.current = null;
    consecutiveRef.current = 0;
    firedRef.current = false;
    isMonitoringRef.current = false;
    setIsMonitoring(false);
  }, []);

  const startMonitoring = useCallback(async () => {
    if (isMonitoringRef.current) return;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
      });
      streamRef.current = stream;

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
            // Release this monitor's mic/AudioContext BEFORE the callback starts
            // recording, so SpeechRecognition gets a clean, uncontended capture
            // (otherwise interim transcription is starved).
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
      // Mic access denied or unavailable — silently skip barge-in
    }
  }, [opts.thresholdRms, opts.consecutiveFrames, stopMonitoring]);

  return { startMonitoring, stopMonitoring, isMonitoring };
}
