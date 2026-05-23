import { useRef, useState, useCallback } from 'react';
import type { RefObject } from 'react';
import { aiApi } from '../../api/gateway';
import type { CallSession } from './useCallSession';
import type { useTtsQueue } from './useTtsQueue';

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

            mutations.appendProspectTurn(event.prospectResponse, event.warmthDelta);
            mutations.setActive();
            setStreamingContent('');
            setIsStreaming(false);
            return;
          } else if (event.type === 'error') {
            throw new Error(event.message);
          }
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        ttsQueue.reset();
        setStreamingContent('');
        setIsStreaming(false);
        mutations.setActive();
        mutations.setSessionError(err instanceof Error ? err.message : 'An error occurred');
      }
    },
    [sessionRef, mutations, ttsQueue],
  );

  return { submitStreamingTurn, isStreaming, streamingContent, abortCurrentTurn };
}
