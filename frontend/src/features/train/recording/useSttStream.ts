import { useRef, useCallback } from 'react';
import { aiApi } from '@/api/gateway';

// How long to wait after `stop()` for the provider to flush its last segment. Deepgram answers a
// CloseStream in well under this; the cap exists so a wedged socket cannot hold the turn open —
// the recorded blob is still there and `/ai/transcribe` finishes the turn instead.
const FINALIZE_TIMEOUT_MS = 1500;

// Audio recorded before the handshake completes is held, not dropped. The first timeslice fires
// ~100 ms after the rep starts talking and a TLS handshake takes about as long, and chunk 0 carries
// the WebM EBML header — without it Deepgram cannot decode the container and returns empty results
// for the whole turn. `deepgram-ws.ts` buffers on the gateway for the same reason; that buffer cannot
// help a chunk the browser never put on the wire.
//
// The cap bounds a socket that never opens: past it the turn fails over to the recorded blob rather
// than accumulating an utterance nobody will receive. ~2 MB is roughly two minutes of Opus.
const MAX_BUFFERED_BYTES = 2 * 1024 * 1024;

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
 * Everything the socket sends goes through one ordered queue, so no audio is lost to the handshake
 * and no control frame overtakes the audio in front of it. The first live call (2026-08-07) lost the
 * WebM header to the handshake on two turns out of three and transcribed nothing.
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
  /**
   * `C6c` — proper nouns to bias the recogniser towards: the persona's name, title and company, and
   * the product being pitched. Read from a ref at `start` time so a new array identity per render
   * cannot churn the callback and, through it, the recorder that depends on it.
   */
  keyterms?: string[];
  onInterim?: (text: string) => void;
  onSpeechFinal?: () => void;
}): SttStream {
  const { enabled, keyterms, onInterim, onSpeechFinal } = options;

  const socketRef = useRef<WebSocket | null>(null);
  const statusRef = useRef<SttStatus>('idle');
  const finalsRef = useRef<string[]>([]);
  const interimRef = useRef<string>('');
  // Resolvers waiting on `finalize()`; settled by the `done` frame, an error, or the timeout.
  const waitersRef = useRef<((text: string) => void)[]>([]);
  const finalizeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // One ordered outbound queue for the socket. Audio and control frames share it, so `stop` cannot
  // overtake the last chunk of the turn — and that chunk is the whole point of half-closing.
  const outboundRef = useRef<(ArrayBuffer | string)[]>([]);
  const bufferedBytesRef = useRef(0);
  // Blob→ArrayBuffer is async, so conversions are chained: a WebM cluster stream is order-dependent
  // and two `.then()`s racing would interleave the audio.
  const writeChainRef = useRef<Promise<void>>(Promise.resolve());
  // Guards a chained write from a previous turn landing in this one's queue.
  const sessionRef = useRef(0);
  const keytermsRef = useRef<string[]>([]);
  keytermsRef.current = keyterms ?? [];
  // The gateway can refuse the socket outright (AI_STT_STREAMING_ENABLED off, or this tenant opted
  // out). That answer is fixed for the session, so remember it: the client gate is no longer a
  // per-tenant flag it can read, and without this a disabled environment would pay a doomed
  // handshake on every single turn before falling back to /ai/transcribe.
  const serverRefusedRef = useRef(false);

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

  // Drains the queue in order, and only once the socket can actually take it.
  const flush = useCallback(() => {
    const socket = socketRef.current;
    if (!socket || socket.readyState !== WebSocket.OPEN) return;
    const queued = outboundRef.current;
    if (queued.length === 0) return;
    outboundRef.current = [];
    bufferedBytesRef.current = 0;
    for (const frame of queued) socket.send(frame);
  }, []);

  const teardown = useCallback(
    (status: SttStatus) => {
      const socket = socketRef.current;
      socketRef.current = null;
      statusRef.current = status;
      outboundRef.current = [];
      bufferedBytesRef.current = 0;
      if (socket) {
        try {
          socket.close();
        } catch {
          // Already closed.
        }
      }
      settle();
    },
    [settle],
  );

  const enqueue = useCallback(
    (frame: ArrayBuffer | string) => {
      if (typeof frame !== 'string') bufferedBytesRef.current += frame.byteLength;
      outboundRef.current.push(frame);
      flush();
      // Still buffered after a flush means the socket never opened. Failing here resolves finalize()
      // empty, which is how the recorder learns to transcribe the blob instead.
      if (bufferedBytesRef.current > MAX_BUFFERED_BYTES) teardown('failed');
    },
    [flush, teardown],
  );

  const close = useCallback(() => teardown('idle'), [teardown]);

  const start = useCallback(
    (language?: string) => {
      if (!enabled || serverRefusedRef.current || socketRef.current) return;

      finalsRef.current = [];
      interimRef.current = '';
      statusRef.current = 'connecting';
      outboundRef.current = [];
      bufferedBytesRef.current = 0;
      writeChainRef.current = Promise.resolve();
      sessionRef.current += 1;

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
        // Written directly, not queued: the gateway opens the provider session on this frame, so it
        // has to precede the audio waiting behind it.
        socket.send(JSON.stringify({ type: 'start', language, keyterms: keytermsRef.current }));
        flush();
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
          // A refusal is a statement about the environment, not about this turn: stop opening
          // sockets. Any other error is transient and the next turn tries again.
          if (frame.code === 'STT_STREAMING_DISABLED') serverRefusedRef.current = true;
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
        outboundRef.current = [];
        bufferedBytesRef.current = 0;
        if (statusRef.current !== 'failed') statusRef.current = 'idle';
        settle();
      };
    },
    [enabled, flush, onInterim, onSpeechFinal, settle],
  );

  const sendChunk = useCallback(
    (chunk: Blob) => {
      if (!socketRef.current) return;
      const session = sessionRef.current;
      // Chunks are forwarded verbatim — the gateway relays the container bytes straight through, so
      // there is nothing to decode or resample on either side.
      writeChainRef.current = writeChainRef.current
        .then(async () => {
          const buffer = await chunk.arrayBuffer();
          if (sessionRef.current !== session) return;
          enqueue(buffer);
        })
        .catch(() => {
          // A blob that will not convert costs this chunk, not the turn.
        });
    },
    [enqueue],
  );

  const stop = useCallback(() => {
    if (!socketRef.current) return;
    const session = sessionRef.current;
    // Queued behind the write chain on purpose: MediaRecorder's final chunk is still converting when
    // stop() is called, and a half-close that overtakes it makes the gateway discard the tail of the
    // utterance (deepgram-ws.ts refuses audio once CloseStream has gone out).
    writeChainRef.current = writeChainRef.current
      .then(() => {
        if (sessionRef.current !== session) return;
        enqueue(JSON.stringify({ type: 'stop' }));
      })
      .catch(() => {
        // Nothing to half-close if the chain already failed.
      });
  }, [enqueue]);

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
