import { useRef, useState, useCallback } from 'react';
import type { RefObject } from 'react';
import { aiApi } from '../../api/gateway';
import type { Gender, Personality, Difficulty } from '../../types';

const MS_MIME = 'audio/mpeg';
const canStream =
  typeof window !== 'undefined' &&
  'MediaSource' in window &&
  MediaSource.isTypeSupported(MS_MIME);

type Slot = { url: string; cleanup: () => void; isFiller?: boolean } | null | undefined;

// Hard cap on filler playback so it can never overrun the real reply (Phase 2 C1).
const FILLER_MAX_MS = 1200;

function pipeToMediaSource(
  ms: MediaSource,
  body: ReadableStream<Uint8Array>,
  signal: AbortSignal,
): void {
  ms.addEventListener(
    'sourceopen',
    () => {
      let sb: SourceBuffer;
      try {
        sb = ms.addSourceBuffer(MS_MIME);
      } catch {
        return;
      }

      const queue: Uint8Array<ArrayBuffer>[] = [];
      let appending = false;
      let streamDone = false;

      const flush = () => {
        if (appending || queue.length === 0) return;
        appending = true;
        sb.appendBuffer(queue.shift()!);
      };

      sb.addEventListener('updateend', () => {
        appending = false;
        if (queue.length > 0) {
          flush();
        } else if (streamDone && ms.readyState === 'open') {
          ms.endOfStream();
        }
      });

      const reader = body.getReader();
      void (async () => {
        try {
          while (true) {
            if (signal.aborted) { reader.cancel(); break; }
            const { done, value } = await reader.read();
            if (done) {
              streamDone = true;
              if (!appending && queue.length === 0 && ms.readyState === 'open') {
                ms.endOfStream();
              }
              break;
            }
            queue.push(value as Uint8Array<ArrayBuffer>);
            flush();
          }
        } catch {
          // stream aborted or network error — audio element handles stall
        }
      })();
    },
    { once: true },
  );
}

export function useTtsQueue(
  audioRef: RefObject<HTMLAudioElement | null>,
  // Voice is resolved server-side from { gender, language }; the client just forwards the persona.
  opts: { language: string; gender?: Gender; personality?: Personality; difficulty?: Difficulty },
) {
  // Voice params are read at enqueue time from a ref, not the render closure: the opener enqueues in the
  // same tick handleStart populates the persona, before React commits it, so a closure value would still be
  // the pre-call default (gender undefined → female voice). primeVoice() lets the opener push the real
  // persona in synchronously; the per-render assignment keeps the ref current for every later turn.
  const voiceParamsRef = useRef(opts);
  voiceParamsRef.current = opts;
  const slots = useRef<Slot[]>([]);
  const abortCtrls = useRef<AbortController[]>([]);
  const nextEnqueueIndex = useRef(0);
  const nextPlayIndex = useRef(0);
  const isPlayingRef = useRef(false);
  const resetRequestedRef = useRef(false);
  const fillerIndexRef = useRef<number | null>(null);
  const fillerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // enqueue → cancelFiller → tryPlayOrdered form a cycle; break it with a function ref.
  const cancelFillerRef = useRef<() => void>(() => {});

  const [isPlaying, setIsPlaying] = useState(false);

  const clearFillerState = useCallback(() => {
    if (fillerTimerRef.current !== null) {
      clearTimeout(fillerTimerRef.current);
      fillerTimerRef.current = null;
    }
    fillerIndexRef.current = null;
  }, []);

  const tryPlayOrdered = useCallback(() => {
    if (!audioRef.current || isPlayingRef.current || resetRequestedRef.current) return;

    const idx = nextPlayIndex.current;
    if (idx >= nextEnqueueIndex.current) return;
    const slot = slots.current[idx];
    if (slot === undefined) return;

    // A queued filler is pointless when the first real slot is already ready (cache hit /
    // near-instant TTS) — skip straight to the real audio.
    if (slot?.isFiller && slots.current[idx + 1]) {
      nextPlayIndex.current++;
      slot.cleanup();
      clearFillerState();
      tryPlayOrdered();
      return;
    }

    nextPlayIndex.current++;

    if (!slot) {
      tryPlayOrdered();
      return;
    }

    isPlayingRef.current = true;
    setIsPlaying(true);
    if (slot.isFiller) {
      fillerTimerRef.current = setTimeout(() => cancelFillerRef.current(), FILLER_MAX_MS);
    }
    // Setting src here triggers MediaSource sourceopen → piping starts
    audioRef.current.src = slot.url;
    audioRef.current.onended = () => {
      if (slot.isFiller) clearFillerState();
      slot.cleanup();
      isPlayingRef.current = false;
      setIsPlaying(false);
      if (!resetRequestedRef.current) tryPlayOrdered();
    };
    void audioRef.current.play().catch(() => {
      if (slot.isFiller) clearFillerState();
      slot.cleanup();
      isPlayingRef.current = false;
      setIsPlaying(false);
      if (!resetRequestedRef.current) tryPlayOrdered();
    });
  }, [audioRef, clearFillerState]);

  // Cancel the filler the moment the first real slot is ready (or on the hard cap): stop its
  // playback and hand the audio element straight to the ordered queue. Idempotent.
  const cancelFiller = useCallback(() => {
    const idx = fillerIndexRef.current;
    if (idx === null || resetRequestedRef.current) return;
    if (nextPlayIndex.current <= idx) {
      // Not started yet — drop the slot so playback skips it.
      slots.current[idx]?.cleanup();
      slots.current[idx] = null;
      clearFillerState();
      tryPlayOrdered();
      return;
    }
    // The filler is the currently playing slot (it is always the first one).
    if (isPlayingRef.current && audioRef.current) {
      audioRef.current.pause();
      audioRef.current.onended = null;
      isPlayingRef.current = false;
      setIsPlaying(false);
      clearFillerState();
      tryPlayOrdered();
    }
  }, [audioRef, clearFillerState, tryPlayOrdered]);
  cancelFillerRef.current = cancelFiller;

  /**
   * Seed a preloaded filler clip as slot 0 before the first real sentence enqueues (Phase 2 C1).
   * The caller owns the object URL — it is reused across turns, so the slot cleanup is a no-op
   * and reset() must never revoke it. No-op unless the queue is empty.
   */
  const seedFiller = useCallback(
    (url: string) => {
      if (resetRequestedRef.current || nextEnqueueIndex.current !== 0) return;
      const idx = nextEnqueueIndex.current++;
      fillerIndexRef.current = idx;
      slots.current[idx] = { url, cleanup: () => {}, isFiller: true };
      tryPlayOrdered();
    },
    [tryPlayOrdered],
  );

  // The filler's cancel signal: the first real slot after it turned ready (its TTS response
  // arrived — for short replies the whole MP3 arrives with the headers). Failed slots don't
  // cancel; the filler keeps masking the gap until the next sentence or the hard cap.
  const handoverFromFiller = useCallback((idx: number) => {
    if (fillerIndexRef.current !== null && idx === fillerIndexRef.current + 1) {
      cancelFillerRef.current();
    }
  }, []);

  const enqueue = useCallback(
    (text: string) => {
      if (resetRequestedRef.current) return;
      const { language, gender, personality, difficulty } = voiceParamsRef.current;
      const idx = nextEnqueueIndex.current++;
      slots.current[idx] = undefined;
      const ctrl = new AbortController();
      abortCtrls.current[idx] = ctrl;

      void (async () => {
        try {
          if (canStream) {
            const res = await aiApi.ttsFetch(text, { language, gender, personality, difficulty }, ctrl.signal);
            if (resetRequestedRef.current) return;
            if (!res.body) throw new Error('no body');

            const ms = new MediaSource();
            const url = URL.createObjectURL(ms);
            const cleanup = () => URL.revokeObjectURL(url);

            // Slot ready immediately — sourceopen fires when audio.src is set in tryPlayOrdered
            slots.current[idx] = { url, cleanup };
            pipeToMediaSource(ms, res.body, ctrl.signal);
            handoverFromFiller(idx);
            tryPlayOrdered();
          } else {
            const blob = await aiApi.tts(text, { language, gender, personality, difficulty }, ctrl.signal);
            if (resetRequestedRef.current) return;
            const url = URL.createObjectURL(blob);
            slots.current[idx] = { url, cleanup: () => URL.revokeObjectURL(url) };
            handoverFromFiller(idx);
            tryPlayOrdered();
          }
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') return;
          slots.current[idx] = null;
          tryPlayOrdered();
        }
      })();
    },
    // language/gender/personality/difficulty are read live from voiceParamsRef, not closed over here.
    [tryPlayOrdered, handoverFromFiller],
  );

  const reset = useCallback(() => {
    resetRequestedRef.current = true;

    clearFillerState();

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
  }, [audioRef, clearFillerState]);

  // Enqueue an already-resolved audio clip (e.g. a pre-recorded opener fetched as a Blob) into the ordered
  // queue, so it plays through the same path as synthesized replies — isPlaying flips true (clearing the
  // opener loader) and barge-in arms during playback. The object URL is one-shot; cleanup revokes it.
  const enqueueClip = useCallback(
    (url: string, cleanup: () => void = () => URL.revokeObjectURL(url)) => {
      if (resetRequestedRef.current) return;
      const idx = nextEnqueueIndex.current++;
      slots.current[idx] = { url, cleanup };
      tryPlayOrdered();
    },
    [tryPlayOrdered],
  );

  // Push the live persona voice context in synchronously — used by the opener, which enqueues before the
  // session persona is committed to render state (see voiceParamsRef).
  const primeVoice = useCallback(
    (params: { language?: string; gender?: Gender; personality?: Personality; difficulty?: Difficulty }) => {
      voiceParamsRef.current = { ...voiceParamsRef.current, ...params };
    },
    [],
  );

  return { enqueue, enqueueClip, seedFiller, reset, isPlaying, primeVoice };
}
