import { useState, useRef, useCallback, useEffect } from 'react';
import { trimSilence } from './audioUtils';
import { useWebSpeech } from './recording/useWebSpeech';
import { useSilenceDetector } from './recording/useSilenceDetector';
import { useWhisperInterim } from './recording/useWhisperInterim';
import type { SttStream } from './recording/useSttStream';

/**
 * How much armed-but-unspoken audio to hold before recycling the capture.
 *
 * The pre-roll exists to catch the onset of a reply, not to record a rep thinking. Past this the
 * capture restarts from a fresh WebM stream rather than trimming the buffer: chunk 0 carries the
 * EBML header, so dropping it strips the container, and dropping middle clusters leaves the
 * timestamp jump `C6c` already flagged as a hazard. The restart happens in silence — by definition,
 * since barge-in has not fired — so the ~20 ms seam costs nothing.
 */
const PREROLL_MAX_MS = 10_000;

/**
 * The live transcript in two parts: what the recogniser has settled on, and what it is still
 * revising. Only the uplink can tell them apart; the local recognisers report everything as
 * `pending`, which is honest — a Web Speech guess is never settled.
 */
export interface InterimTranscript {
  settled: string;
  pending: string;
}

const EMPTY_INTERIM: InterimTranscript = { settled: '', pending: '' };

interface AudioRecorderState {
  isRecording: boolean;
  isProcessingAudio: boolean;
  audioBlob: Blob | null;
  transcriptionResult: string | null;
  interimTranscript: InterimTranscript;
  error: string | null;
  speechStatus: string | null;
}

interface AudioRecorderActions {
  /**
   * Begin capturing, without beginning a turn. Returns the stream so barge-in can watch the same one
   * instead of opening a second microphone. Call it the moment the turn becomes the rep's.
   */
  armRecording: () => Promise<MediaStream | null>;
  /** The rep has started talking: the armed capture becomes the turn, pre-roll included. */
  commitRecording: () => void;
  /** Drop an armed capture that never became a turn. No-op once committed. */
  disarmRecording: () => void;
  /** Arm and commit in one step — walkie and hold, where the rep says when the turn starts. */
  startRecording: () => Promise<void>;
  stopRecording: () => void;
  /** Hands the microphone back. Call it when the call ends — not between turns. */
  releaseMic: () => void;
  /**
   * Mute, at the track. `enabled = false` keeps the capture running and sends silence, which is what
   * a handset's mute key does and the only version that behaves: stopping the track ends the
   * microphone for the rest of the call, and `releaseMic` is the one thing allowed to do that.
   *
   * The flag is remembered, because the stream is not permanent — a device unplugged mid-call sends
   * `acquireStream` back to `getUserMedia`, and a fresh track comes up live. A mic that un-mutes
   * itself because a headset was replugged is the failure this exists to prevent.
   */
  setMicMuted: (muted: boolean) => void;
  /**
   * Live text from the streaming uplink. Wire it to `useSttStream`'s `onInterim`: the stream is
   * constructed before this hook, so the setter cannot be handed over at construction and has to
   * come back out. It writes the same `interimTranscript` the local recognisers do, so there stays
   * one piece of interim state with one clearing path.
   */
  reportUplinkInterim: (settled: string, pending: string) => void;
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
 *
 * **Capture is armed before it is committed.** See {@link armRecording} — in `auto` mode the recorder
 * runs from the moment the turn becomes the rep's, and barge-in only decides *when the rep started
 * talking*, not when audio starts existing.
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
  const [interimTranscript, setInterimTranscript] = useState<InterimTranscript>(EMPTY_INTERIM);
  const [error, setError] = useState<string | null>(null);
  // Diagnostic: last Web Speech recognition state/error (null = working or idle).
  const [speechStatus, setSpeechStatus] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const mimeTypeRef = useRef<string>('audio/webm');
  // Whether the running capture is a turn. Everything recorded while false is pre-roll: kept, but
  // not transcribed and not submittable.
  const committedRef = useRef(false);
  const prerollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const clearPrerollTimer = useCallback(() => {
    if (prerollTimerRef.current !== null) {
      clearInterval(prerollTimerRef.current);
      prerollTimerRef.current = null;
    }
  }, []);

  // "A turn is in progress" — which is not the same as "the recorder is running" now that it also
  // runs while merely armed. Web Speech and the Whisper interim both gate on this.
  const isActive = useCallback(
    () => committedRef.current && mediaRecorderRef.current?.state === 'recording',
    [],
  );

  // Held in a ref so the precedence check below is a stable callback: `useSttStream` returns a fresh
  // object every render, and `useWebSpeech` captures its `onInterim` once per turn.
  const sttStreamRef = useRef(sttStream);
  sttStreamRef.current = sttStream;

  /**
   * The uplink's live text. It outranks both local recognisers for the whole turn, because it is
   * better at exactly the two things they are worst at: it receives the pre-roll, so it has the onset
   * they start too late to hear, and it is the only one carrying the call's keyterms — the persona
   * and product names a generic recogniser reliably mangles.
   */
  const reportUplinkInterim = useCallback(
    (settled: string, pending: string) => setInterimTranscript({ settled, pending }),
    [],
  );

  const acceptLocalInterim = useCallback((text: string) => {
    // Keyed on the uplink being *alive*, not on who spoke last: a socket that dies mid-turn flips
    // this back and the local recognisers resume drawing, rather than leaving the rep watching text
    // frozen at the moment of the drop. With streaming off it is never true, so the screen behaves
    // exactly as it did before C6a.
    if (sttStreamRef.current?.isActive()) return;
    // All pending: a local recogniser revises its whole guess until the turn ends, so nothing it
    // says has settled.
    setInterimTranscript({ settled: '', pending: text });
  }, []);

  const webSpeech = useWebSpeech({
    onInterim: acceptLocalInterim,
    onStatus: setSpeechStatus,
    isActive,
  });
  const silenceDetector = useSilenceDetector();
  const whisperInterim = useWhisperInterim();

  const stopRecording = useCallback(() => {
    silenceDetector.stop();
    webSpeech.stop();
    whisperInterim.stop();
    clearPrerollTimer();
    // The uplink is half-closed in `onstop`, not here: `recorder.stop()` below is what makes
    // MediaRecorder emit its final `dataavailable`, and half-closing before that chunk exists throws
    // away the end of the utterance — the very thing the half-close is for.
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      // Flagged here rather than in `onstop` so `isRecording` and `isProcessingAudio` change in one
      // batch. `onstop` is asynchronous, and in the gap the barge-in controller sees an idle screen,
      // re-arms, and recycles the very capture that still owes us the turn.
      if (committedRef.current) setIsProcessingAudio(true);
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  }, [silenceDetector, webSpeech, whisperInterim, clearPrerollTimer]);

  const releaseMic = useCallback(() => {
    clearPrerollTimer();
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }, [clearPrerollTimer]);

  // A ref rather than state: nothing here renders on it, and `acquireStream` has to read the current
  // value from inside a callback that must not take a new identity when mute changes — the barge-in
  // controller keys its effect on `armRecording`'s identity, and re-running it mid-turn discards the
  // pre-roll that hook exists to hold.
  const mutedRef = useRef(false);
  const setMicMuted = useCallback((muted: boolean) => {
    mutedRef.current = muted;
    streamRef.current?.getAudioTracks().forEach((track) => {
      track.enabled = !muted;
    });
  }, []);

  // Leaving the page must not leave the mic indicator on.
  useEffect(() => releaseMic, [releaseMic]);

  /**
   * The microphone is acquired **once per call**, not once per turn.
   *
   * `getUserMedia` costs 100–300 ms, and in auto mode recording re-arms the instant the prospect
   * stops talking — so a rep who answers immediately was speaking before the track existed.
   *
   * That term is real but it was never the big one, and treating it as the whole story left the
   * defect looking fixed while prod transcripts kept opening mid-word: "Mean, firstly…" for "I
   * mean", "Corp and other firms…", a Russian reply opening on a half-formed syllable. The rest is
   * in {@link armRecording}.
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
    // Before it is handed to anyone. A track acquired while muted must not come up live.
    if (mutedRef.current) stream.getAudioTracks().forEach((track) => { track.enabled = false; });
    streamRef.current = stream;
    return stream;
  }, [releaseMic]);

  // Starts a fresh MediaRecorder over the persistent stream. Chunks accumulate; whether they are
  // also transcribed depends on `committedRef`.
  const beginCapture = useCallback(
    (stream: MediaStream) => {
      const previous = mediaRecorderRef.current;
      if (previous && previous.state !== 'inactive') {
        // Detach before stopping. MediaRecorder emits one last `dataavailable` on stop, and that
        // chunk would land in the next capture's list — splicing the tail of one WebM stream onto
        // the head of another, which is undecodable.
        previous.ondataavailable = null;
        previous.onstop = null;
        previous.stop();
      }
      chunksRef.current = [];

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : '';
      mimeTypeRef.current = mimeType || 'audio/webm';

      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data.size === 0) return;
        chunksRef.current.push(e.data);
        // Pre-roll is held, not streamed: the uplink does not exist yet. `commitRecording` replays
        // everything held here the moment it opens one.
        if (committedRef.current) sttStream?.sendChunk(e.data);
      };

      recorder.onstop = () => {
        // An uncommitted capture is pre-roll being recycled or dropped. There is no turn to submit.
        if (!committedRef.current) return;
        committedRef.current = false;

        whisperInterim.stop();
        // Half-close, not close: the provider still owes the last segment of the turn. Safe to send
        // here and only here — the spec fires the final `dataavailable` before `stop`, so that chunk
        // is already queued in the uplink and the half-close lands behind it.
        sttStream?.stop();
        const rawBlob = new Blob(chunksRef.current, { type: mimeTypeRef.current });
        // The mic stays open between turns on purpose — see acquireStream. `releaseMic` ends it.

        // C6a: when the uplink is live it owns the transcript, and its last segment arrives *after*
        // stop() — the provider flushes on half-close. Waiting for it here is what keeps the end of
        // the utterance.
        if (sttStream?.isActive()) {
          setInterimTranscript(EMPTY_INTERIM);
          void sttStream.finalize().then(({ text, complete }) => {
            setIsProcessingAudio(false);
            // Only a stream that reached `done` may speak for the turn. Anything else — a dead
            // socket, a wedged one, the finalize timeout — leaves a *prefix* of what the rep said,
            // and submitting that truncates the turn with nothing to show it happened. A null here
            // routes the turn onto the recorded blob, which is whole.
            setTranscriptionResult(complete ? text || null : null);
            setAudioBlob(rawBlob);
          });
          return;
        }

        const capturedTranscript = webSpeech.transcriptRef.current.trim() || null;
        setInterimTranscript(EMPTY_INTERIM);
        setTranscriptionResult(capturedTranscript);

        // Web Speech already produced a transcript → Whisper is skipped downstream, so
        // skip silence trimming (audio decode) entirely and submit immediately. The raw
        // blob is unused since preTranscript wins in submitStreamingTurn.
        if (capturedTranscript) {
          setIsProcessingAudio(false);
          setAudioBlob(rawBlob);
          return;
        }

        const timeout = new Promise<Blob>((resolve) => setTimeout(() => resolve(rawBlob), 3000));
        void Promise.race([trimSilence(rawBlob).catch(() => rawBlob), timeout]).then((blob) => {
          setIsProcessingAudio(false);
          setAudioBlob(blob);
        });
      };

      recorder.start(100);
    },
    [sttStream, webSpeech, whisperInterim],
  );

  /**
   * Arm: start capturing now, so the onset of the reply is already on disk when the rep is judged to
   * have started talking.
   *
   * In `auto` mode the only caller of `commitRecording` is barge-in, and barge-in needs six
   * consecutive frames above an RMS floor before it fires. A soft onset never clears that floor on
   * its first syllable — "I" in "I mean" is quiet, "mean" is loud — so a recorder started *by* the
   * trigger begins at the loud syllable and the transcript reads "Mean, firstly". Capturing from the
   * moment the turn is the rep's removes the detector from the audio path entirely; it now only
   * marks where speech began.
   */
  const armRecording = useCallback(async (): Promise<MediaStream | null> => {
    // A committed turn is not ours to restart.
    if (committedRef.current) return streamRef.current;
    // Already armed and still waiting for speech: keep the pre-roll rather than starting a new one.
    // Arming has to be idempotent — the controller's effect re-runs on state churn around a turn
    // boundary, and a re-arm that restarted capture would throw away the onset it exists to hold.
    const armed = mediaRecorderRef.current;
    if (armed && armed.state === 'recording') return streamRef.current;

    setError(null);
    setAudioBlob(null);
    setTranscriptionResult(null);
    setInterimTranscript(EMPTY_INTERIM);
    setSpeechStatus(null);

    try {
      const stream = await acquireStream();
      beginCapture(stream);
      clearPrerollTimer();
      prerollTimerRef.current = setInterval(() => {
        if (committedRef.current) return;
        beginCapture(stream);
      }, PREROLL_MAX_MS);
      return stream;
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
      return null;
    }
  }, [acquireStream, beginCapture, clearPrerollTimer]);

  const commitRecording = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    if (committedRef.current || !recorder || recorder.state !== 'recording') return;

    clearPrerollTimer();
    committedRef.current = true;

    // The uplink opens now and is handed the pre-roll first, oldest chunk first. `chunksRef[0]`
    // carries the WebM EBML header, so the provider still sees a decodable container from byte zero
    // — this is precisely the case the hook's ordered outbound queue was built for, and why no WebM
    // splicing is involved anywhere here.
    sttStream?.start(sttLanguage);
    for (const chunk of chunksRef.current) sttStream?.sendChunk(chunk);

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
        // The same precedence, one rung lower. This poll costs a billed `/ai/transcribe` call every
        // `interimMs` purely to draw text, so suppressing it while the uplink is up is a real saving
        // as well as the fix for two sources fighting over one line of screen.
        isSpeechWorking: () => sttStreamRef.current?.isActive() === true || webSpeech.isWorkingRef.current,
        isActive,
        onText: acceptLocalInterim,
        interimMs,
      });
    }

    // Silence auto-stop — only in auto mode (positive timeout). Its minimum-recording window starts
    // here, not at arm time: the rep has only just begun speaking.
    const stream = streamRef.current;
    if (stream && silenceTimeoutMs && silenceTimeoutMs > 0) {
      silenceDetector.start(stream, silenceTimeoutMs, stopRecording);
    }
  }, [
    acceptLocalInterim,
    clearPrerollTimer,
    sttStream,
    sttLanguage,
    webSpeech,
    lang,
    transcribeChunk,
    whisperInterim,
    isActive,
    interimMs,
    silenceTimeoutMs,
    silenceDetector,
    stopRecording,
  ]);

  const disarmRecording = useCallback(() => {
    // A committed capture belongs to a turn in flight; only `stopRecording` ends that.
    if (committedRef.current) return;
    clearPrerollTimer();
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      recorder.ondataavailable = null;
      recorder.onstop = null;
      recorder.stop();
    }
    mediaRecorderRef.current = null;
    chunksRef.current = [];
  }, [clearPrerollTimer]);

  const startRecording = useCallback(async () => {
    const stream = await armRecording();
    if (stream) commitRecording();
  }, [armRecording, commitRecording]);

  return {
    isRecording,
    isProcessingAudio,
    audioBlob,
    transcriptionResult,
    interimTranscript,
    error,
    speechStatus,
    armRecording,
    commitRecording,
    disarmRecording,
    startRecording,
    stopRecording,
    releaseMic,
    setMicMuted,
    reportUplinkInterim,
  };
}
