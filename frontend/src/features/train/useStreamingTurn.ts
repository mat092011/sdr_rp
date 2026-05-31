import { useRef, useState, useCallback } from 'react';
import type { RefObject } from 'react';
import { aiApi } from '../../api/gateway';
import type { CallSession, CallConfig } from './useCallSession';
import type { useTtsQueue } from './useTtsQueue';

type ChatStream = ReturnType<typeof aiApi.chatStream>;

type TtsQueue = ReturnType<typeof useTtsQueue>;

interface SessionMutations {
  appendUserTurn: (text: string) => void;
  appendProspectTurn: (text: string, warmthDelta: number) => void;
  setProcessing: () => void;
  setActive: () => void;
  setSessionError: (msg: string | null) => void;
}

const MIN_SENTENCE_LEN = 2;
const SOFT_LEN_CAP = 140;

// Voice safety net: prompts emit paraverbal stage directions as parentheticals
// — "(flat)", "(without looking up)", "(long pause)" — which TTS would otherwise read
// aloud ("Noted. Flat."). Strip only COMPLETE (...) groups so a mid-stream unclosed "("
// waits for its close on the next token rather than being over-trimmed. Does NOT trim the
// ends — the running TTS buffer relies on trailing whitespace as a word separator between
// streamed tokens; callers trim where they need a final string.
function stripStageDirections(s: string): string {
  return s.replace(/\([^)]*\)/g, '').replace(/[ \t]{2,}/g, ' ');
}

// A fragment with no letters/digits (e.g. a bare "…" silence) is not speakable — skip it.
function hasSpeakableContent(s: string): boolean {
  return /[\p{L}\p{N}]/u.test(s);
}

// Flush completed utterances to TTS as eagerly as possible for low latency.
// A sentence ends at terminal punctuation [.!?…] followed by whitespace OR end of
// the current buffer (so the final/only sentence of a short opener flushes immediately).
// Language-agnostic — no uppercase lookahead, so Cyrillic streams too.
function splitIntoSentences(buffer: string): { sentences: string[]; remainder: string } {
  const sentences: string[] = [];
  let remainder = buffer;

  // 1. Pull off any sentence terminated by punctuation.
  const re = /^([\s\S]*?[.!?…]+)(\s+|$)/;
  let match: RegExpExecArray | null;
  while ((match = re.exec(remainder)) !== null) {
    const sentence = match[1].trim();
    if (sentence.length >= MIN_SENTENCE_LEN) sentences.push(sentence);
    remainder = remainder.slice(match[0].length);
  }

  // 2. Soft cap: if a run-on (no terminator) grows too long, flush at the last space.
  if (remainder.length > SOFT_LEN_CAP) {
    const cut = remainder.lastIndexOf(' ', SOFT_LEN_CAP);
    if (cut >= MIN_SENTENCE_LEN) {
      const chunk = remainder.slice(0, cut).trim();
      if (chunk.length >= MIN_SENTENCE_LEN) sentences.push(chunk);
      remainder = remainder.slice(cut + 1);
    }
  }

  return { sentences, remainder };
}

export function useStreamingTurn(
  sessionRef: RefObject<CallSession>,
  mutations: SessionMutations,
  ttsQueue: TtsQueue,
) {
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingContent, setStreamingContent] = useState('');
  const abortCtrlRef = useRef<AbortController | null>(null);

  // Speculative opener prefetch: holds the in-flight LLM result (text + warmthDelta) keyed
  // by a config fingerprint, plus its own abort controller so a config change can cancel it.
  // The TTS audio is buffered in the (primed) ttsQueue and released on commit.
  const prefetchRef = useRef<{
    key: string;
    promise: Promise<{ text: string; warmthDelta: number } | null>;
    abort: AbortController;
  } | null>(null);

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
    async (
      stream: ChatStream,
      onProspectTurn: (text: string, warmthDelta: number) => void,
      // When false, skip live transcript display updates — used by the silent opener
      // prefetch, which buffers TTS without rendering anything on the setup screen.
      updateContent = true,
    ) => {
      let accumulatedText = '';
      let sentenceBuffer = '';

      for await (const event of stream) {
        if (event.type === 'token') {
          accumulatedText += event.text;
          sentenceBuffer += event.text;

          // Strip WARMTH_DELTA annotation + stage directions from display (gateway strips
          // WARMTH_DELTA in the done event, but raw tokens include it)
          if (updateContent) {
            const displayText = stripStageDirections(
              accumulatedText.replace(/\s*WARMTH_DELTA:[\s\S]*$/, ''),
            ).trimEnd();
            setStreamingContent(displayText);
          }

          // Also strip from sentence buffer before sending to TTS
          const cleanBuffer = stripStageDirections(
            sentenceBuffer.replace(/\s*WARMTH_DELTA:[\s\S]*$/, ''),
          );
          const { sentences, remainder } = splitIntoSentences(cleanBuffer);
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

  const submitStreamingTurn = useCallback(
    async (audioBlob: Blob, preTranscript?: string | null) => {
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
      } = sessionRef.current;

      if (!persona) throw new Error('Call not configured');

      // Clear any leftover audio from previous turn
      ttsQueue.reset();

      mutations.setSessionError(null);
      mutations.setProcessing();
      setIsStreaming(true);
      setStreamingContent('');
      abortCtrlRef.current = new AbortController();

      try {
        const userText = preTranscript?.trim()
          ? preTranscript.trim()
          : (await aiApi.transcribe(audioBlob)).text;
        mutations.appendUserTurn(userText);

        const history = prevTranscript.map((turn) => ({
          role: turn.role === 'rep' ? ('user' as const) : ('assistant' as const),
          content: turn.content,
        }));

        const stream = aiApi.chatStream(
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
          },
          abortCtrlRef.current.signal,
        );

        await consumeChatStream(stream, (text, warmthDelta) => {
          mutations.appendProspectTurn(text, warmthDelta);
          mutations.setActive();
        });

        setStreamingContent('');
        setIsStreaming(false);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        ttsQueue.reset();
        setStreamingContent('');
        setIsStreaming(false);
        mutations.setActive();
        mutations.setSessionError(err instanceof Error ? err.message : 'An error occurred');
      }
    },
    [sessionRef, mutations, ttsQueue, consumeChatStream],
  );

  // Streams the AI prospect's opener line (first turn) sentence-by-sentence to TTS,
  // mirroring submitStreamingTurn but without a user message / transcription step.
  const streamOpener = useCallback(
    async (config: CallConfig) => {
      ttsQueue.reset();
      mutations.setSessionError(null);
      mutations.setProcessing();
      setIsStreaming(true);
      setStreamingContent('');
      abortCtrlRef.current = new AbortController();

      try {
        const stream = aiApi.chatStream(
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
          },
          abortCtrlRef.current.signal,
        );

        // From the freshly configured session (warmth 5, turnIndex 0), appendProspectTurn
        // seeds the opener turn with the correct warmth and turnIndex.
        await consumeChatStream(stream, (text, warmthDelta) => {
          mutations.appendProspectTurn(text, warmthDelta);
          mutations.setActive();
        });

        setStreamingContent('');
        setIsStreaming(false);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        ttsQueue.reset();
        setStreamingContent('');
        setIsStreaming(false);
        mutations.setActive();
        mutations.setSessionError(err instanceof Error ? err.message : 'An error occurred');
      }
    },
    [mutations, ttsQueue, consumeChatStream],
  );

  // Cancel an in-flight opener prefetch and drop its buffered audio.
  const discardPrefetch = useCallback(() => {
    prefetchRef.current?.abort.abort();
    prefetchRef.current = null;
    ttsQueue.reset();
  }, [ttsQueue]);

  // Speculatively generate the opener (LLM + TTS) while the user is still on the setup
  // screen, buffering audio in the primed ttsQueue. `key` is a config fingerprint; calling
  // again with the same key is a no-op, a different key discards the stale prefetch first.
  // Does NOT touch the live call session — commitOpener() does that on Start.
  const prefetchOpener = useCallback(
    (config: CallConfig, key: string) => {
      if (prefetchRef.current?.key === key) return;
      discardPrefetch();

      ttsQueue.reset();
      ttsQueue.prime();

      const abort = new AbortController();
      const promise = (async (): Promise<{ text: string; warmthDelta: number } | null> => {
        try {
          const stream = aiApi.chatStream(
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
            },
            abort.signal,
          );

          let captured: { text: string; warmthDelta: number } | null = null;
          await consumeChatStream(
            stream,
            (text, warmthDelta) => {
              captured = { text, warmthDelta };
            },
            false,
          );
          return captured;
        } catch {
          // Aborted (config changed) or network error — fall back to a live opener.
          return null;
        }
      })();

      prefetchRef.current = { key, promise, abort };
    },
    [ttsQueue, consumeChatStream, discardPrefetch],
  );

  // If a prefetch matching `key` exists, await it, release the buffered audio, and return
  // the opener text + warmthDelta for the caller to seed the session. Returns null when
  // there is no usable prefetch (caller should then run streamOpener live).
  const commitOpener = useCallback(
    async (key: string): Promise<{ text: string; warmthDelta: number } | null> => {
      const pf = prefetchRef.current;
      if (!pf || pf.key !== key) {
        discardPrefetch();
        return null;
      }
      prefetchRef.current = null;

      const result = await pf.promise;
      if (!result) {
        ttsQueue.reset();
        return null;
      }
      ttsQueue.release();
      return result;
    },
    [ttsQueue, discardPrefetch],
  );

  return {
    submitStreamingTurn,
    streamOpener,
    prefetchOpener,
    commitOpener,
    discardPrefetch,
    isStreaming,
    streamingContent,
    abortCurrentTurn,
  };
}
