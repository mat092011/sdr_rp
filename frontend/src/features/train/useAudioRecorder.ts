import { useState, useRef, useCallback } from 'react';
import { trimSilence } from './audioUtils';
import { useWebSpeech } from './recording/useWebSpeech';
import { useSilenceDetector } from './recording/useSilenceDetector';
import { useWhisperInterim } from './recording/useWhisperInterim';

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

/**
 * Captures mic audio and produces a final blob + best-effort live transcript. It composes three
 * independent subsystems over a single MediaRecorder:
 *  - {@link useWebSpeech}      — primary client-side transcription (low latency)
 *  - {@link useWhisperInterim} — server-side fallback when Web Speech yields nothing
 *  - {@link useSilenceDetector} — auto-stop after a quiet gap (auto mode only)
 */
export function useAudioRecorder(
  options: {
    // silenceTimeoutMs null/0/undefined → no silence auto-stop (walkie/hold modes).
    silenceTimeoutMs?: number | null;
    lang?: string;
    // Fallback live transcription: when Web Speech yields nothing (e.g. network-blocked),
    // the growing audio is sent here every ~interimMs to show live-ish interim text.
    transcribeChunk?: (blob: Blob) => Promise<string>;
    interimMs?: number;
  } = {},
): AudioRecorderState & AudioRecorderActions {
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
  const mimeTypeRef = useRef<string>('audio/webm');

  const isActive = useCallback(() => mediaRecorderRef.current?.state === 'recording', []);

  const webSpeech = useWebSpeech({
    onInterim: setInterimTranscript,
    onStatus: setSpeechStatus,
    isActive,
  });
  const silenceDetector = useSilenceDetector();
  const whisperInterim = useWhisperInterim();

  const stopRecording = useCallback(() => {
    silenceDetector.stop();
    webSpeech.stop();
    whisperInterim.stop();
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  }, [silenceDetector, webSpeech, whisperInterim]);

  const startRecording = useCallback(async () => {
    setError(null);
    setAudioBlob(null);
    setTranscriptionResult(null);
    setInterimTranscript('');
    setSpeechStatus(null);
    chunksRef.current = [];

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
      });
      streamRef.current = stream;

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : '';
      mimeTypeRef.current = mimeType || 'audio/webm';

      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = () => {
        whisperInterim.stop();
        const rawBlob = new Blob(chunksRef.current, { type: mimeTypeRef.current });
        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;

        const capturedTranscript = webSpeech.transcriptRef.current.trim() || null;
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
        const timeout = new Promise<Blob>((resolve) => setTimeout(() => resolve(rawBlob), 3000));
        void Promise.race([trimSilence(rawBlob).catch(() => rawBlob), timeout]).then((blob) => {
          setIsProcessingAudio(false);
          setAudioBlob(blob);
        });
      };

      recorder.start(100);
      setIsRecording(true);

      // Primary client-side transcription (Whisper fallback if unsupported/empty).
      webSpeech.start(lang);

      // Chunked-Whisper interim fallback — live-ish text when Web Speech yields nothing.
      if (transcribeChunk) {
        whisperInterim.start({
          buildBlob: () =>
            chunksRef.current.length > 0
              ? new Blob(chunksRef.current.slice(), { type: mimeTypeRef.current })
              : null,
          transcribe: transcribeChunk,
          isSpeechWorking: () => webSpeech.isWorkingRef.current,
          isActive,
          onText: setInterimTranscript,
          interimMs,
        });
      }

      // Silence auto-stop — only in auto mode (positive timeout).
      if (silenceTimeoutMs && silenceTimeoutMs > 0) {
        silenceDetector.start(stream, silenceTimeoutMs, stopRecording);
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
  }, [silenceTimeoutMs, lang, transcribeChunk, interimMs, isActive, webSpeech, silenceDetector, whisperInterim, stopRecording]);

  return {
    isRecording,
    isProcessingAudio,
    audioBlob,
    transcriptionResult,
    interimTranscript,
    error,
    speechStatus,
    startRecording,
    stopRecording,
  };
}
