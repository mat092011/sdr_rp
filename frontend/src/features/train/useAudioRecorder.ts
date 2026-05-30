import { useState, useRef, useCallback } from 'react';
import { trimSilence } from './audioUtils';

const SILENCE_RMS_THRESHOLD = 0.015;
const SILENCE_CHECK_INTERVAL_MS = 100;
const MIN_RECORDING_BEFORE_SILENCE_MS = 500;

interface SpeechRecognitionResult {
  isFinal: boolean;
  [index: number]: { transcript: string } | undefined;
}
interface SpeechRecognitionResultList {
  length: number;
  [index: number]: SpeechRecognitionResult | undefined;
}
interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: SpeechRecognitionResultList;
}
interface SpeechRecognitionErrorEventLike extends Event {
  error: string;
  message?: string;
}
interface SpeechRecognitionLike extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}
interface SpeechRecognitionCtor {
  new(): SpeechRecognitionLike;
}

interface AudioRecorderState {
  isRecording: boolean;
  isProcessingAudio: boolean;
  audioBlob: Blob | null;
  transcriptionResult: string | null;
  interimTranscript: string;
  error: string | null;
  speechStatus: string | null;
}

interface AudioRecorderActions {
  startRecording: () => Promise<void>;
  stopRecording: () => void;
}

export function useAudioRecorder(
  options: {
    silenceTimeoutMs?: number | null;
    lang?: string;
    // Fallback live transcription: when Web Speech yields nothing (e.g. network-blocked),
    // the growing audio is sent here every ~interimMs to show live-ish interim text.
    transcribeChunk?: (blob: Blob) => Promise<string>;
    interimMs?: number;
  } = {},
): AudioRecorderState & AudioRecorderActions {
  // silenceTimeoutMs null/0/undefined → no silence auto-stop (walkie/hold modes).
  const { silenceTimeoutMs = 1200, lang = 'en-US', transcribeChunk, interimMs = 1200 } = options;

  const [isRecording, setIsRecording] = useState(false);
  const [isProcessingAudio, setIsProcessingAudio] = useState(false);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [transcriptionResult, setTranscriptionResult] = useState<string | null>(null);
  const [interimTranscript, setInterimTranscript] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  // Diagnostic: last Web Speech recognition state/error (null = working or idle).
  const [speechStatus, setSpeechStatus] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);

  const silenceCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const silenceIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const lastSpeechAtRef = useRef<number>(0);
  const recordingStartedAtRef = useRef<number>(0);

  const speechRecRef = useRef<SpeechRecognitionLike | null>(null);
  const speechTranscriptRef = useRef<string>('');
  // Set when a fatal recognition error occurs (network/permission/etc.) so we stop
  // the onend→restart loop instead of hammering and freezing the page.
  const speechFatalRef = useRef<boolean>(false);
  // Web Speech is actively producing results → don't run the Whisper interim fallback.
  const speechWorkingRef = useRef<boolean>(false);
  // Chunked-Whisper interim fallback state.
  const interimIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const interimBusyRef = useRef<boolean>(false);

  const cleanupSilenceDetection = useCallback(() => {
    if (silenceIntervalRef.current !== null) {
      clearInterval(silenceIntervalRef.current);
      silenceIntervalRef.current = null;
    }
    analyserRef.current = null;
    silenceCtxRef.current?.close().catch(() => {});
    silenceCtxRef.current = null;
  }, []);

  const stopSpeechRecognition = useCallback(() => {
    if (speechRecRef.current) {
      speechRecRef.current.onresult = null;
      speechRecRef.current.onerror = null;
      speechRecRef.current.onend = null;
      try { speechRecRef.current.stop(); } catch { /* ignore */ }
      speechRecRef.current = null;
    }
  }, []);

  const stopInterimTranscription = useCallback(() => {
    if (interimIntervalRef.current !== null) {
      clearInterval(interimIntervalRef.current);
      interimIntervalRef.current = null;
    }
    interimBusyRef.current = false;
  }, []);

  const stopRecording = useCallback(() => {
    cleanupSilenceDetection();
    stopSpeechRecognition();
    stopInterimTranscription();
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  }, [cleanupSilenceDetection, stopSpeechRecognition, stopInterimTranscription]);

  const startRecording = useCallback(async () => {
    setError(null);
    setAudioBlob(null);
    setTranscriptionResult(null);
    setInterimTranscript('');
    setSpeechStatus(null);
    speechTranscriptRef.current = '';
    speechFatalRef.current = false;
    speechWorkingRef.current = false;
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
        stopInterimTranscription();
        const rawBlob = new Blob(chunksRef.current, { type: mimeType || 'audio/webm' });
        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;

        const capturedTranscript = speechTranscriptRef.current.trim() || null;
        setInterimTranscript('');
        setTranscriptionResult(capturedTranscript);

        // Web Speech already produced a transcript → Whisper is skipped downstream, so
        // skip silence trimming (audio decode) entirely and submit immediately. The raw
        // blob is unused since preTranscript wins in submitStreamingTurn.
        if (capturedTranscript) {
          setAudioBlob(rawBlob);
          return;
        }

        setIsProcessingAudio(true);
        const timeout = new Promise<Blob>((resolve) =>
          setTimeout(() => resolve(rawBlob), 3000),
        );
        void Promise.race([trimSilence(rawBlob).catch(() => rawBlob), timeout]).then((blob) => {
          setIsProcessingAudio(false);
          setAudioBlob(blob);
        });
      };

      recorder.start(100);
      setIsRecording(true);

      // Web Speech API — client-side transcription (Whisper fallback if unsupported/empty)
      const win = window as unknown as { SpeechRecognition?: SpeechRecognitionCtor; webkitSpeechRecognition?: SpeechRecognitionCtor };
      const SpeechRecognitionClass = win.SpeechRecognition ?? win.webkitSpeechRecognition;
      if (SpeechRecognitionClass) {
        const rec = new SpeechRecognitionClass();
        rec.lang = lang;
        rec.continuous = true;
        rec.interimResults = true;
        rec.onresult = (event: SpeechRecognitionEventLike) => {
          setSpeechStatus(null); // got results → Web Speech working
          speechWorkingRef.current = true; // suppress Whisper interim fallback
          let interim = '';
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const result = event.results[i];
            if (!result) continue;
            if (result.isFinal) {
              speechTranscriptRef.current += (speechTranscriptRef.current ? ' ' : '') +
                (result[0]?.transcript ?? '');
            } else {
              interim += result[0]?.transcript ?? '';
            }
          }
          setInterimTranscript(
            (speechTranscriptRef.current ? speechTranscriptRef.current + ' ' : '') + interim,
          );
        };
        rec.onerror = (ev: SpeechRecognitionErrorEventLike) => {
          // Surface the reason so we know why live transcription falls back to Whisper.
          console.warn('[SpeechRecognition] error:', ev.error, ev.message ?? '');
          setSpeechStatus(`speech error: ${ev.error}`);
          // Fatal errors won't recover by restarting — flag so onend stops looping.
          const FATAL = ['network', 'not-allowed', 'service-not-allowed', 'audio-capture', 'language-not-supported'];
          if (FATAL.includes(ev.error)) speechFatalRef.current = true;
        };
        rec.onend = () => {
          // Restart only if still recording AND no fatal error (avoid crash loop).
          if (!speechFatalRef.current && mediaRecorderRef.current?.state === 'recording') {
            try { rec.start(); } catch { /* ignore */ }
          }
        };
        try {
          rec.start();
        } catch (e) {
          console.warn('[SpeechRecognition] start threw:', e);
          setSpeechStatus(`speech start failed: ${e instanceof Error ? e.name : 'unknown'}`);
        }
        speechRecRef.current = rec;
      } else {
        setSpeechStatus('speech unsupported in this browser');
      }

      // Chunked-Whisper interim fallback — live-ish text when Web Speech yields nothing
      // (network-blocked / unsupported). Transcribes the growing audio every interimMs.
      // Display only; the accurate final transcript is produced on submit.
      if (transcribeChunk) {
        interimIntervalRef.current = setInterval(() => {
          if (speechWorkingRef.current || interimBusyRef.current) return;
          if (chunksRef.current.length === 0) return;
          if (mediaRecorderRef.current?.state !== 'recording') return;
          interimBusyRef.current = true;
          const blob = new Blob(chunksRef.current.slice(), { type: mimeType || 'audio/webm' });
          void transcribeChunk(blob)
            .then((text) => {
              if (
                text &&
                !speechWorkingRef.current &&
                mediaRecorderRef.current?.state === 'recording'
              ) {
                setInterimTranscript(text);
              }
            })
            .catch(() => { /* drop this tick */ })
            .finally(() => { interimBusyRef.current = false; });
        }, interimMs);
      }

      // Silence detection via AnalyserNode — only in auto mode (positive timeout).
      // walkie/hold modes pass null so the user controls stop; skip this consumer.
      if (silenceTimeoutMs && silenceTimeoutMs > 0) {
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
      }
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
  }, [silenceTimeoutMs, lang, stopRecording, stopInterimTranscription, transcribeChunk, interimMs]);

  return { isRecording, isProcessingAudio, audioBlob, transcriptionResult, interimTranscript, error, speechStatus, startRecording, stopRecording };
}
