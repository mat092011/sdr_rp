import { useRef, useState, useCallback } from 'react';
import type { RefObject } from 'react';
import { aiApi } from '../../api/gateway';
import type { TtsVoice } from '../../types';

const MS_MIME = 'audio/mpeg';
const canStream =
  typeof window !== 'undefined' &&
  'MediaSource' in window &&
  MediaSource.isTypeSupported(MS_MIME);

type Slot = { url: string; cleanup: () => void } | null | undefined;

async function pipeToMediaSource(
  ms: MediaSource,
  body: ReadableStream<Uint8Array>,
  signal: AbortSignal,
  onFirstChunk: () => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    ms.addEventListener(
      'sourceopen',
      () => {
        let sb: SourceBuffer;
        try {
          sb = ms.addSourceBuffer(MS_MIME);
        } catch (e) {
          reject(e);
          return;
        }

        const queue: Uint8Array<ArrayBuffer>[] = [];
        let appending = false;
        let streamDone = false;
        let firstChunk = true;

        const flush = () => {
          if (appending || queue.length === 0) return;
          appending = true;
          sb.appendBuffer(queue.shift()!);
        };

        sb.addEventListener('updateend', () => {
          appending = false;
          if (firstChunk) {
            firstChunk = false;
            onFirstChunk();
          }
          if (queue.length > 0) {
            flush();
          } else if (streamDone) {
            if (ms.readyState === 'open') ms.endOfStream();
            resolve();
          }
        });

        const reader = body.getReader();
        void (async () => {
          try {
            while (true) {
              if (signal.aborted) {
                reader.cancel();
                break;
              }
              const { done, value } = await reader.read();
              if (done) {
                streamDone = true;
                if (!appending && queue.length === 0) {
                  if (ms.readyState === 'open') ms.endOfStream();
                  resolve();
                }
                break;
              }
              queue.push(value as Uint8Array<ArrayBuffer>);
              flush();
            }
          } catch (e) {
            reject(e);
          }
        })();
      },
      { once: true },
    );
  });
}

export function useTtsQueue(audioRef: RefObject<HTMLAudioElement | null>, voice: TtsVoice = 'nova') {
  const slots = useRef<Slot[]>([]);
  const abortCtrls = useRef<AbortController[]>([]);
  const nextEnqueueIndex = useRef(0);
  const nextPlayIndex = useRef(0);
  const isPlayingRef = useRef(false);
  const resetRequestedRef = useRef(false);

  const [isPlaying, setIsPlaying] = useState(false);

  const tryPlayOrdered = useCallback(() => {
    if (!audioRef.current || isPlayingRef.current || resetRequestedRef.current) return;

    const idx = nextPlayIndex.current;
    if (idx >= nextEnqueueIndex.current) return;
    const slot = slots.current[idx];
    if (slot === undefined) return; // not ready yet

    nextPlayIndex.current++;

    if (!slot) {
      tryPlayOrdered(); // failed — skip
      return;
    }

    isPlayingRef.current = true;
    setIsPlaying(true);
    audioRef.current.src = slot.url;
    audioRef.current.onended = () => {
      slot.cleanup();
      isPlayingRef.current = false;
      setIsPlaying(false);
      if (!resetRequestedRef.current) tryPlayOrdered();
    };
    void audioRef.current.play().catch(() => {
      slot.cleanup();
      isPlayingRef.current = false;
      setIsPlaying(false);
      if (!resetRequestedRef.current) tryPlayOrdered();
    });
  }, [audioRef]);

  const enqueue = useCallback(
    (text: string) => {
      if (resetRequestedRef.current) return;
      const idx = nextEnqueueIndex.current++;
      slots.current[idx] = undefined;
      const ctrl = new AbortController();
      abortCtrls.current[idx] = ctrl;

      void (async () => {
        try {
          if (canStream) {
            const res = await aiApi.ttsFetch(text, voice, ctrl.signal);
            if (!res.body) throw new Error('no body');

            const ms = new MediaSource();
            const url = URL.createObjectURL(ms);
            const cleanup = () => URL.revokeObjectURL(url);

            // Start piping — slot becomes ready on first appended chunk
            void pipeToMediaSource(ms, res.body, ctrl.signal, () => {
              if (resetRequestedRef.current) { cleanup(); return; }
              slots.current[idx] = { url, cleanup };
              tryPlayOrdered();
            }).catch(() => {
              if (slots.current[idx] === undefined) {
                // first chunk never arrived
                slots.current[idx] = null;
                cleanup();
                tryPlayOrdered();
              }
            });
          } else {
            // Fallback: buffer full blob (Safari, Firefox)
            const blob = await aiApi.tts(text, voice, ctrl.signal);
            if (resetRequestedRef.current) return;
            const url = URL.createObjectURL(blob);
            slots.current[idx] = { url, cleanup: () => URL.revokeObjectURL(url) };
            tryPlayOrdered();
          }
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') return;
          slots.current[idx] = null;
          tryPlayOrdered();
        }
      })();
    },
    [voice, tryPlayOrdered],
  );

  const reset = useCallback(() => {
    resetRequestedRef.current = true;

    for (const ctrl of abortCtrls.current) ctrl?.abort();
    abortCtrls.current = [];

    for (const slot of slots.current) {
      if (slot) slot.cleanup();
    }
    slots.current = [];
    nextEnqueueIndex.current = 0;
    nextPlayIndex.current = 0;

    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = '';
      audioRef.current.onended = null;
    }

    isPlayingRef.current = false;
    setIsPlaying(false);

    resetRequestedRef.current = false;
  }, [audioRef]);

  return { enqueue, reset, isPlaying };
}
