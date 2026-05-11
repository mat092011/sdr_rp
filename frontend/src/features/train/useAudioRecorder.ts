import { useState, useRef, useCallback } from 'react';
import { trimSilence } from './audioUtils';

const SILENCE_RMS_THRESHOLD = 0.015;
const SILENCE_CHECK_INTERVAL_MS = 100;
const MIN_RECORDING_BEFORE_SILENCE_MS = 500;

interface AudioRecorderState {
  isRecording: boolean;
  audioBlob: Blob | null;
  error: string | null;
}

interface AudioRecorderActions {
  startRecording: () => Promise<void>;
  stopRecording: () => void;
}

export function useAudioRecorder(
  options: { silenceTimeoutMs?: number } = {},
): AudioRecorderState & AudioRecorderActions {
  const { silenceTimeoutMs = 5000 } = options;

  const [isRecording, setIsRecording] = useState(false);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [error, setError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);

  const silenceCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const silenceIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const lastSpeechAtRef = useRef<number>(0);
  const recordingStartedAtRef = useRef<number>(0);

  const cleanupSilenceDetection = useCallback(() => {
    if (silenceIntervalRef.current !== null) {
      clearInterval(silenceIntervalRef.current);
      silenceIntervalRef.current = null;
    }
    analyserRef.current = null;
    silenceCtxRef.current?.close().catch(() => {});
    silenceCtxRef.current = null;
  }, []);

  const stopRecording = useCallback(() => {
    cleanupSilenceDetection();
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  }, [cleanupSilenceDetection]);

  const startRecording = useCallback(async () => {
    setError(null);
    setAudioBlob(null);
    chunksRef.current = [];

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : '';

      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = () => {
        const rawBlob = new Blob(chunksRef.current, { type: mimeType || 'audio/webm' });
        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;

        const timeout = new Promise<Blob>((resolve) =>
          setTimeout(() => resolve(rawBlob), 3000),
        );
        void Promise.race([trimSilence(rawBlob).catch(() => rawBlob), timeout]).then(setAudioBlob);
      };

      recorder.start(100);
      setIsRecording(true);

      // Silence detection via AnalyserNode
      const silenceCtx = new AudioContext();
      silenceCtxRef.current = silenceCtx;
      const source = silenceCtx.createMediaStreamSource(stream);
      const analyser = silenceCtx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      analyserRef.current = analyser;

      const data = new Float32Array(analyser.fftSize);
      recordingStartedAtRef.current = Date.now();
      lastSpeechAtRef.current = Date.now();

      silenceIntervalRef.current = setInterval(() => {
        const an = analyserRef.current;
        if (!an) return;

        an.getFloatTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i] * data[i];
        const rms = Math.sqrt(sum / data.length);

        if (rms > SILENCE_RMS_THRESHOLD) {
          lastSpeechAtRef.current = Date.now();
        }

        const elapsed = Date.now() - recordingStartedAtRef.current;
        const silenceDuration = Date.now() - lastSpeechAtRef.current;

        if (elapsed > MIN_RECORDING_BEFORE_SILENCE_MS && silenceDuration >= silenceTimeoutMs) {
          stopRecording();
        }
      }, SILENCE_CHECK_INTERVAL_MS);
    } catch (err) {
      if (err instanceof DOMException) {
        if (err.name === 'NotAllowedError') {
          setError('Microphone access denied. Please allow microphone access and try again.');
        } else if (err.name === 'NotFoundError') {
          setError('No microphone found. Please connect a microphone and try again.');
        } else {
          setError(`Could not start recording: ${err.message}`);
        }
      } else {
        setError('An unexpected error occurred while accessing the microphone.');
      }
    }
  }, [silenceTimeoutMs, stopRecording]);

  return { isRecording, audioBlob, error, startRecording, stopRecording };
}
