import { useState, useRef, useCallback, useEffect } from 'react';
import { trimSilence } from './audioUtils';
import { useWebSpeech } from './recording/useWebSpeech';
import { useSilenceDetector } from './recording/useSilenceDetector';
import { useWhisperInterim } from './recording/useWhisperInterim';
import type { SttStream } from './recording/useSttStream';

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
  /** Hands the microphone back. Call it when the call ends — not between turns. */
  releaseMic: () => void;
}

/**
 * Captures mic audio and produces a final blob + best-effort live transcript. It composes four
 * independent subsystems over a single MediaRecorder:
 *  - {@link useSttStream}      — C6a: streaming transcription over the gateway uplink, when enabled
 *  - {@link useWebSpeech}      — primary client-side transcription (low latency)
 *  - {@link useWhisperInterim} — server-side fallback when Web Speech yields nothing
 *  - {@link useSilenceDetector} — auto-stop after a quiet gap (auto mode only)
 *
 * `sttStream` is additive: when it is absent or its flag is off, every line below behaves exactly as
 * it did before C6a. Retiring the other three sources is `C6b`, and the roadmap holds that until
 * `C6c` has measured a false-cut rate.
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
    // C6a: the streaming-STT session. Inert unless its own `enabled` flag is on.
    sttStream?: SttStream;
    // The call language as a bare code (`en`/`de`/`ru`/`uk`) for the provider; `lang` is the
    // BCP-47 tag Web Speech wants and the two are not interchangeable.
    sttLanguage?: string;
  } = {},
): AudioRecorderState & AudioRecorderActions {
  const { silenceTimeoutMs = 1200, lang = 'en-US', transcribeChunk, interimMs = 1200, sttStream, sttLanguage } = options;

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
    // The uplink is half-closed in `onstop`, not here: `recorder.stop()` below is what makes
    // MediaRecorder emit its final `dataavailable`, and half-closing before that chunk exists throws
    // away the end of the utterance — the very thing the half-close is for.
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  }, [silenceDetector, webSpeech, whisperInterim]);

  const releaseMic = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }, []);

  // Leaving the page must not leave the mic indicator on.
  useEffect(() => releaseMic, [releaseMic]);

  /**
   * The microphone is acquired **once per call**, not once per turn.
   *
   * `getUserMedia` costs 100–300 ms, and in auto mode recording re-arms the instant the prospect
   * stops talking — so a rep who answers immediately was speaking before the track existed. Prod
   * transcripts on 2026-08-10 show the damage on nearly every reply: "Mean, firstly…" for "I mean",
   * "Corp and other firms…", and a Russian reply that opens "3." where the first syllable was
   * captured half-formed. It predates `C6a` and was hidden by Web Speech owning the transcript.
   */
  const acquireStream = useCallback(async () => {
    const existing = streamRef.current;
    const tracks = existing?.getAudioTracks() ?? [];
    if (existing && tracks.length > 0 && tracks.every((track) => track.readyState === 'live')) {
      return existing;
    }
    // A track that ended on its own (device unplugged, OS revoked it) cannot be revived.
    releaseMic();
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
    });
    streamRef.current = stream;
    return stream;
  }, [releaseMic]);

  const startRecording = useCallback(async () => {
    setError(null);
    setAudioBlob(null);
    setTranscriptionResult(null);
    setInterimTranscript('');
    setSpeechStatus(null);
    chunksRef.current = [];

    try {
      const stream = await acquireStream();

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : '';
      mimeTypeRef.current = mimeType || 'audio/webm';

      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
          chunksRef.current.push(e.data);
          // The same timeslice feeds both paths: the blob is still assembled, so a streaming miss
          // can always fall back to /ai/transcribe.
          sttStream?.sendChunk(e.data);
        }
      };

      recorder.onstop = () => {
        whisperInterim.stop();
        // Half-close, not close: the provider still owes the last segment of the turn. Safe to send
        // here and only here — the spec fires the final `dataavailable` before `stop`, so that chunk
        // is already queued in the uplink and the half-close lands behind it.
        sttStream?.stop();
        const rawBlob = new Blob(chunksRef.current, { type: mimeTypeRef.current });
        // The mic stays open between turns on purpose — see acquireStream. `releaseMic` ends it.

        // C6a: when the uplink is live it owns the transcript, and its last segment arrives *after*
        // stop() — the provider flushes on half-close. Waiting for it here is what keeps the end of
        // the utterance; `finalize()` is capped and resolves '' on failure, which drops the turn
        // back onto the blob path below via a null preTranscript.
        if (sttStream?.isActive()) {
          setInterimTranscript('');
          setIsProcessingAudio(true);
          void sttStream.finalize().then((streamedText) => {
            setIsProcessingAudio(false);
            setTranscriptionResult(streamedText || null);
            setAudioBlob(rawBlob);
          });
          return;
        }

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

      // C6a: open the uplink before the first timeslice fires, so no audio is buffered on the
      // client waiting for a socket that has not been asked for yet.
      sttStream?.start(sttLanguage);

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
          setError('MIC_DENIED');
        } else if (err.name === 'NotFoundError') {
          setError('NO_MIC');
        } else {
          setError(`MIC_START:${err.message}`);
        }
      } else {
        setError('MIC_UNEXPECTED');
      }
    }
  }, [acquireStream, silenceTimeoutMs, lang, transcribeChunk, interimMs, isActive, webSpeech, silenceDetector, whisperInterim, stopRecording, sttStream, sttLanguage]);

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
    releaseMic,
  };
}
