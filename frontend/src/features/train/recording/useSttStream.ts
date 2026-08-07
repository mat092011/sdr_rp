import { useRef, useCallback } from 'react';
import { aiApi } from '@/api/gateway';

// How long to wait after `stop()` for the provider to flush its last segment. Deepgram answers a
// CloseStream in well under this; the cap exists so a wedged socket cannot hold the turn open —
// the recorded blob is still there and `/ai/transcribe` finishes the turn instead.
const FINALIZE_TIMEOUT_MS = 1500;

type SttStatus = 'idle' | 'connecting' | 'streaming' | 'failed';

interface ServerFrame {
  type: 'ready' | 'interim' | 'final' | 'utteranceEnd' | 'done' | 'error';
  text?: string;
  speechFinal?: boolean;
  code?: string;
}

export interface SttStream {
  start: (language?: string) => void;
  sendChunk: (chunk: Blob) => void;
  /** Half-close: the provider still owes the last segment of the turn. */
  stop: () => void;
  /** Resolves with the settled transcript once the stream ends, or '' if it never produced one. */
  finalize: () => Promise<string>;
  /** Abort without waiting — call teardown, barge-in, unmount. */
  close: () => void;
  isActive: () => boolean;
}

/**
 * C6a — streams mic audio to the gateway and receives transcript events, so transcription overlaps
 * speech instead of starting after it (`docs/strategy/roadmap.md`, `C6`).
 *
 * Composed into {@link useAudioRecorder} as an *additional* tap on the same MediaStream: when
 * `enabled` is false no socket is ever constructed and the recorder behaves exactly as before. That
 * is the invariant `useSttStream.test.tsx` pins.
 *
 * Failure is not fatal by design. A dead socket resolves `finalize()` with '', the recorder reports
 * no pre-transcript, and `submitStreamingTurn` transcribes the recorded blob over `/ai/transcribe` —
 * the turn survives, it just costs today's latency.
 *
 * `onSpeechFinal` fires when the provider's own endpointing decides the rep stopped talking. It is
 * what `C6c` will use to retire the 1200 ms client silence detector; nothing consumes it yet.
 */
export function useSttStream(options: {
  enabled: boolean;
  onInterim?: (text: string) => void;
  onSpeechFinal?: () => void;
}): SttStream {
  const { enabled, onInterim, onSpeechFinal } = options;

  const socketRef = useRef<WebSocket | null>(null);
  const statusRef = useRef<SttStatus>('idle');
  const finalsRef = useRef<string[]>([]);
  const interimRef = useRef<string>('');
  // Resolvers waiting on `finalize()`; settled by the `done` frame, an error, or the timeout.
  const waitersRef = useRef<((text: string) => void)[]>([]);
  const finalizeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const settle = useCallback(() => {
    if (finalizeTimerRef.current !== null) {
      clearTimeout(finalizeTimerRef.current);
      finalizeTimerRef.current = null;
    }
    const text = finalsRef.current.join(' ').trim();
    const waiters = waitersRef.current;
    waitersRef.current = [];
    for (const resolve of waiters) resolve(text);
  }, []);

  const close = useCallback(() => {
    const socket = socketRef.current;
    socketRef.current = null;
    statusRef.current = 'idle';
    if (socket) {
      try {
        socket.close();
      } catch {
        // Already closed.
      }
    }
    settle();
  }, [settle]);

  const start = useCallback(
    (language?: string) => {
      if (!enabled || socketRef.current) return;

      finalsRef.current = [];
      interimRef.current = '';
      statusRef.current = 'connecting';

      let socket: WebSocket;
      try {
        socket = new WebSocket(aiApi.transcribeStreamUrl());
      } catch {
        statusRef.current = 'failed';
        return;
      }
      socketRef.current = socket;
      socket.binaryType = 'arraybuffer';

      socket.onopen = () => {
        statusRef.current = 'streaming';
        socket.send(JSON.stringify({ type: 'start', language }));
      };

      socket.onmessage = (event: MessageEvent<string>) => {
        let frame: ServerFrame;
        try {
          frame = JSON.parse(event.data) as ServerFrame;
        } catch {
          return;
        }

        if (frame.type === 'interim') {
          interimRef.current = frame.text ?? '';
          onInterim?.([...finalsRef.current, interimRef.current].join(' ').trim());
          return;
        }
        if (frame.type === 'final') {
          interimRef.current = '';
          if (frame.text) finalsRef.current.push(frame.text);
          onInterim?.(finalsRef.current.join(' ').trim());
          if (frame.speechFinal) onSpeechFinal?.();
          return;
        }
        if (frame.type === 'done') {
          statusRef.current = 'idle';
          settle();
          return;
        }
        if (frame.type === 'error') {
          statusRef.current = 'failed';
          settle();
        }
      };

      socket.onerror = () => {
        statusRef.current = 'failed';
        settle();
      };

      socket.onclose = () => {
        socketRef.current = null;
        if (statusRef.current !== 'failed') statusRef.current = 'idle';
        settle();
      };
    },
    [enabled, onInterim, onSpeechFinal, settle],
  );

  const sendChunk = useCallback((chunk: Blob) => {
    const socket = socketRef.current;
    if (!socket || socket.readyState !== WebSocket.OPEN) return;
    // Chunks are forwarded verbatim — the gateway relays the container bytes straight through, so
    // there is nothing to decode or resample on either side.
    void chunk.arrayBuffer().then((buffer) => {
      if (socketRef.current === socket && socket.readyState === WebSocket.OPEN) socket.send(buffer);
    });
  }, []);

  const stop = useCallback(() => {
    const socket = socketRef.current;
    if (!socket || socket.readyState !== WebSocket.OPEN) return;
    socket.send(JSON.stringify({ type: 'stop' }));
  }, []);

  const finalize = useCallback(() => {
    if (!socketRef.current && statusRef.current !== 'streaming') {
      return Promise.resolve(finalsRef.current.join(' ').trim());
    }
    return new Promise<string>((resolve) => {
      waitersRef.current.push(resolve);
      if (finalizeTimerRef.current === null) {
        finalizeTimerRef.current = setTimeout(settle, FINALIZE_TIMEOUT_MS);
      }
    });
  }, [settle]);

  const isActive = useCallback(() => socketRef.current !== null || statusRef.current === 'streaming', []);

  return { start, sendChunk, stop, finalize, close, isActive };
}
