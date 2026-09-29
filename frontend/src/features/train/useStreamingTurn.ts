import { useRef, useState, useCallback } from 'react';
import type { RefObject } from 'react';
import { aiApi } from '../../api/gateway';
import type { CallSession, CallConfig } from './useCallSession';
import type { useTtsQueue } from './useTtsQueue';
import {
  stripStageDirections,
  stripWarmthDelta,
  hasSpeakableContent,
  splitIntoSentences,
} from './streamParsing';
import { openerIdentity } from './openers';

type ChatStream = ReturnType<typeof aiApi.chatStream>;

type TtsQueue = ReturnType<typeof useTtsQueue>;

// i18n key surfaced as a soft hint (not a hard error) when STT returns nothing.
export const NO_SPEECH_KEY = 'session.noSpeech';

// E14: every value reaching `setSessionError` is an i18n key, never a raw message. A failing turn used
// to render `err.message` verbatim, which is how a browser's untranslated "Failed to fetch" ended up on
// screen mid-call. `fetch` rejects with a `TypeError` on any network-level failure — that is the one
// case worth telling apart, because the turn was never sent and retrying is the right advice.
export const NETWORK_ERROR_KEY = 'session.networkError';
export const TURN_FAILED_KEY = 'session.turnFailed';

// Sentinel thrown when transcription is empty, so runStream can skip the turn silently
// (no empty bubble, no rejected request) and just prompt the user to speak again.
class EmptyTranscriptError extends Error {}

/**
 * Fallback transcription is the turn's last line of defence, so it does not get one attempt.
 *
 * By the time it runs the uplink has already failed or was never open, and the recorded blob is the
 * only remaining copy of what the rep said. Firing once meant a three-second connectivity drop lost
 * the turn outright: the POST failed while the network was still down, and nothing retried when it
 * came back (found 2026-08-18, running the `P2-C6a` socket-kill leg).
 */
const TRANSCRIBE_RETRIES = 2;
const TRANSCRIBE_BACKOFF_MS = 700;
const ONLINE_WAIT_MS = 10_000;

/** Resolves as soon as the browser reports connectivity again, or the cap expires, or the turn aborts. */
function waitForOnline(signal: AbortSignal): Promise<void> {
  if (typeof navigator === 'undefined' || navigator.onLine !== false) return Promise.resolve();
  return new Promise((resolve) => {
    const settle = () => {
      clearTimeout(timer);
      window.removeEventListener('online', settle);
      signal.removeEventListener('abort', settle);
      resolve();
    };
    const timer = setTimeout(settle, ONLINE_WAIT_MS);
    window.addEventListener('online', settle);
    signal.addEventListener('abort', settle);
  });
}

async function transcribeWithRetry(blob: Blob, language: string, signal: AbortSignal): Promise<string> {
  for (let attempt = 0; ; attempt += 1) {
    await waitForOnline(signal);
    if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
    try {
      return (await aiApi.transcribe(blob, language, signal)).text.trim();
    } catch (error) {
      // Only a network-level failure is worth repeating. `fetch` rejects with a TypeError when the
      // request never reached anyone, which is exactly what a connectivity drop produces. A gateway
      // that answered, and an aborted turn, are both decisions — retrying either only delays the
      // truth by two seconds.
      const retryable = error instanceof TypeError && !signal.aborted;
      if (!retryable || attempt >= TRANSCRIBE_RETRIES) throw error;
      await new Promise((resolve) => setTimeout(resolve, TRANSCRIBE_BACKOFF_MS * (attempt + 1)));
    }
  }
}

interface SessionMutations {
  appendUserTurn: (text: string) => void;
  appendProspectTurn: (text: string, warmthDelta: number) => void;
  setProcessing: () => void;
  setActive: () => void;
  setSessionError: (msg: string | null) => void;
}

export function useStreamingTurn(
  sessionRef: RefObject<CallSession>,
  mutations: SessionMutations,
  ttsQueue: TtsQueue,
  getFillerUrl?: (warmth: number) => string | null,
) {
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingContent, setStreamingContent] = useState('');
  const abortCtrlRef = useRef<AbortController | null>(null);

  const abortCurrentTurn = useCallback(() => {
    abortCtrlRef.current?.abort();
    ttsQueue.reset();
    setIsStreaming(false);
    setStreamingContent('');
    mutations.setActive();
  }, [ttsQueue, mutations]);

  // Shared stream consumer: accumulates tokens, streams each completed sentence
  // to TTS, and invokes onProspectTurn once the stream signals 'done'.
  const consumeChatStream = useCallback(
    async (stream: ChatStream, onProspectTurn: (text: string, warmthDelta: number) => void) => {
      let accumulatedText = '';
      let sentenceBuffer = '';

      for await (const event of stream) {
        if (event.type === 'token') {
          accumulatedText += event.text;
          sentenceBuffer += event.text;

          // Strip WARMTH_DELTA annotation + stage directions from display (gateway strips
          // WARMTH_DELTA in the done event, but raw tokens include it).
          setStreamingContent(stripStageDirections(stripWarmthDelta(accumulatedText)).trimEnd());

          // Also strip from the sentence buffer before sending to TTS.
          const { sentences, remainder } = splitIntoSentences(stripWarmthDelta(sentenceBuffer));
          sentenceBuffer = remainder;
          for (const s of sentences) if (hasSpeakableContent(s)) ttsQueue.enqueue(s);
        } else if (event.type === 'done') {
          const remaining = stripStageDirections(sentenceBuffer).trim();
          if (remaining.length >= 3 && hasSpeakableContent(remaining)) ttsQueue.enqueue(remaining);
          onProspectTurn(event.prospectResponse, event.warmthDelta);
          return;
        } else if (event.type === 'error') {
          throw new Error(event.message);
        }
      }
    },
    [ttsQueue],
  );

  // Shared lifecycle for both the opener and a normal turn: reset TTS, flip streaming
  // flags, open a fresh AbortController, consume the stream, and handle abort/errors.
  // `openStream` does any per-turn prep (e.g. transcription) and returns the chat stream.
  const runStream = useCallback(
    async (openStream: (signal: AbortSignal) => Promise<ChatStream>, opts?: { useFiller?: boolean }) => {
      ttsQueue.reset();
      // Filler (Phase 2 C1): seed slot 0 right after the reset so something is audible within
      // ~0.5 s of turn submit — it masks STT + LLM TTFB + TTS TTFB and is cancelled by the
      // first real sentence becoming ready (or the hard cap in useTtsQueue).
      if (opts?.useFiller) {
        // Filler tone reflects the prospect's current (pre-turn) warmth — the queue picks the matching
        // bucket's clip. warmthScore is read live so the filler warms up as the relationship does.
        const fillerUrl = getFillerUrl?.(sessionRef.current.warmthScore);
        if (fillerUrl) ttsQueue.seedFiller(fillerUrl);
      }
      mutations.setSessionError(null);
      mutations.setProcessing();
      setIsStreaming(true);
      setStreamingContent('');
      abortCtrlRef.current = new AbortController();

      try {
        const stream = await openStream(abortCtrlRef.current.signal);
        await consumeChatStream(stream, (text, warmthDelta) => {
          mutations.appendProspectTurn(text, warmthDelta);
          mutations.setActive();
        });
        setStreamingContent('');
        setIsStreaming(false);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        // No speech captured: skip the turn, return to active (auto-mode re-arms the mic),
        // and show a soft hint instead of a hard error.
        if (err instanceof EmptyTranscriptError) {
          ttsQueue.reset();
          setStreamingContent('');
          setIsStreaming(false);
          mutations.setSessionError(NO_SPEECH_KEY);
          mutations.setActive();
          return;
        }
        ttsQueue.reset();
        setStreamingContent('');
        setIsStreaming(false);
        mutations.setActive();
        // The message itself is for the console, not the rep: provider text is English-only, often
        // names an internal route, and a network failure has no message worth reading at all.
        console.error('Train turn failed', err);
        mutations.setSessionError(err instanceof TypeError ? NETWORK_ERROR_KEY : TURN_FAILED_KEY);
      }
    },
    [sessionRef, mutations, ttsQueue, consumeChatStream, getFillerUrl],
  );

  const submitStreamingTurn = useCallback(
    (audioBlob: Blob, preTranscript?: string | null) =>
      runStream(async (signal) => {
        const {
          persona,
          callType,
          language,
          difficulty,
          transcript: prevTranscript,
          turnIndex,
          warmthScore,
          campaignContext,
          campaignId,
          callSessionId,
        } = sessionRef.current;

        if (!persona) throw new Error('Call not configured');

        // A `preTranscript` reaches here only from a stream that ran to completion — `useSttStream`
        // resolves incomplete otherwise and the recorder passes null, so a truncated utterance takes
        // the blob path below rather than being submitted as the whole turn.
        const userText = preTranscript?.trim()
          ? preTranscript.trim()
          : await transcribeWithRetry(audioBlob, language, signal);
        if (!userText) throw new EmptyTranscriptError();
        mutations.appendUserTurn(userText);

        const history = prevTranscript.map((turn) => ({
          role: turn.role === 'rep' ? ('user' as const) : ('assistant' as const),
          content: turn.content,
        }));

        return aiApi.chatStream(
          {
            callType: callType ?? 'cold_call',
            persona,
            language,
            difficulty,
            currentWarmth: warmthScore,
            history,
            userMessage: userText,
            turnIndex,
            campaignContext,
            campaignId,
            callSessionId,
          },
          signal,
        );
      }, { useFiller: true }),
    [sessionRef, mutations, runStream],
  );

  // Streams the AI prospect's opener line (first turn) — mirrors submitStreamingTurn but
  // without a user message / transcription step (warmth 5, turnIndex 0, empty history).
  const streamOpener = useCallback(
    (config: CallConfig, callSessionId?: string) => {
      // Prime the TTS voice from config before the opener enqueues: handleStart sets the persona and calls
      // this in the same tick, so the queue's render-derived gender is still the pre-call default (female).
      // Without this the first line of every male persona speaks in the female voice (B1). The freshly
      // reserved callSessionId rides along for the same reason — it is not in render state yet either.
      ttsQueue.primeVoice({
        language: config.language,
        gender: config.persona.gender,
        personality: config.persona.personality,
        difficulty: config.difficulty,
        callSessionId,
      });
      return runStream((signal) =>
        Promise.resolve(
          aiApi.chatStream(
            {
              callType: config.callType,
              persona: config.persona,
              language: config.language,
              difficulty: config.difficulty,
              currentWarmth: 5,
              history: [],
              userMessage: '[CALL_CONNECTED]',
              turnIndex: 0,
              campaignContext: config.campaignContext,
              campaignId: config.campaignId,
              callSessionId,
            },
            signal,
          ),
        ),
      );
    },
    [runStream, ttsQueue],
  );

  // Play the pre-recorded opener clip instead of generating it live: fixed native name, instant first line,
  // and the voice matches the active engine (the gateway serves the right pack). Falls back to the live
  // streamOpener when no clip exists (not generated yet) or the fetch fails — that path keeps the B1 fix.
  const playPrerecordedOpener = useCallback(
    async (config: CallConfig, callSessionId?: string) => {
      const gender = config.persona.gender ?? 'female';
      let blob: Blob | null = null;
      try {
        // callSessionId makes the gateway serve the pack for the engine pinned on this call, so a
        // Standard-tier call never opens with an HD-voiced clip.
        blob = await aiApi.opener({ language: config.language, gender, callSessionId });
      } catch {
        blob = null;
      }
      if (!blob) return streamOpener(config, callSessionId);

      ttsQueue.primeVoice({ callSessionId });
      ttsQueue.reset();
      mutations.setSessionError(null);
      // Seed the opener line into the transcript so the LLM's first real turn has consistent history
      // (warmth stays 5, turnIndex → 1 — same as the live opener's done event).
      mutations.appendProspectTurn(openerIdentity(config.language, gender).text, 0);
      ttsQueue.enqueueClip(URL.createObjectURL(blob));
      mutations.setActive();
    },
    [ttsQueue, mutations, streamOpener],
  );

  return { submitStreamingTurn, streamOpener, playPrerecordedOpener, isStreaming, streamingContent, abortCurrentTurn };
}
