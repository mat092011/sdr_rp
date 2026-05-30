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

function splitIntoSentences(buffer: string): { sentences: string[]; remainder: string } {
  const sentences: string[] = [];
  // Split on sentence-ending punctuation followed by whitespace + uppercase
  const re = /[.!?]+(?=\s+[A-Z])/g;
  let lastIndex = 0;
  let match;

  while ((match = re.exec(buffer)) !== null) {
    const end = match.index + match[0].length;
    const sentence = buffer.slice(lastIndex, end).trim();
    if (sentence.length >= 10) {
      sentences.push(sentence);
      lastIndex = end;
    }
  }

  return { sentences, remainder: buffer.slice(lastIndex) };
}

export function useStreamingTurn(
  sessionRef: RefObject<CallSession>,
  mutations: SessionMutations,
  ttsQueue: TtsQueue,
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

          // Strip WARMTH_DELTA annotation from display (gateway strips it in done event,
          // but raw tokens include it)
          const displayText = accumulatedText.replace(/\s*WARMTH_DELTA:[\s\S]*$/, '').trimEnd();
          setStreamingContent(displayText);

          // Also strip from sentence buffer before sending to TTS
          const cleanBuffer = sentenceBuffer.replace(/\s*WARMTH_DELTA:[\s\S]*$/, '');
          const { sentences, remainder } = splitIntoSentences(cleanBuffer);
          sentenceBuffer = remainder;
          for (const s of sentences) ttsQueue.enqueue(s);
        } else if (event.type === 'done') {
          const remaining = sentenceBuffer.trim();
          if (remaining.length >= 3) ttsQueue.enqueue(remaining);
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

  return { submitStreamingTurn, streamOpener, isStreaming, streamingContent, abortCurrentTurn };
}
