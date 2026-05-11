import { useRef, useState, useCallback } from 'react';
import type { RefObject } from 'react';
import { aiApi } from '../../api/gateway';
import type { TtsVoice } from '../../types';

export function useTtsQueue(audioRef: RefObject<HTMLAudioElement | null>, voice: TtsVoice = 'nova') {
  const audioQueueRef = useRef<string[]>([]);
  const pendingTextsRef = useRef<{ text: string; abortCtrl: AbortController }[]>([]);
  const isConvertingRef = useRef(false);
  const isPlayingRef = useRef(false);
  const currentAbortCtrlRef = useRef<AbortController | null>(null);
  const resetRequestedRef = useRef(false);

  const [isPlaying, setIsPlaying] = useState(false);

  const tryPlay = useCallback(() => {
    if (!audioRef.current || isPlayingRef.current || audioQueueRef.current.length === 0) return;

    const url = audioQueueRef.current.shift()!;
    isPlayingRef.current = true;
    setIsPlaying(true);

    audioRef.current.src = url;
    audioRef.current.onended = () => {
      URL.revokeObjectURL(url);
      isPlayingRef.current = false;
      setIsPlaying(false);
      if (!resetRequestedRef.current) tryPlay();
    };

    void audioRef.current.play().catch(() => {
      URL.revokeObjectURL(url);
      isPlayingRef.current = false;
      setIsPlaying(false);
      if (!resetRequestedRef.current) tryPlay();
    });
  }, [audioRef]);

  const processNext = useCallback(async () => {
    if (isConvertingRef.current || pendingTextsRef.current.length === 0) return;
    isConvertingRef.current = true;

    const item = pendingTextsRef.current.shift()!;
    currentAbortCtrlRef.current = item.abortCtrl;

    try {
      const blob = await aiApi.tts(item.text, voice, item.abortCtrl.signal);
      if (!resetRequestedRef.current) {
        audioQueueRef.current.push(URL.createObjectURL(blob));
        tryPlay();
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      // TTS failed for this sentence — skip it silently
    } finally {
      isConvertingRef.current = false;
      currentAbortCtrlRef.current = null;
      if (!resetRequestedRef.current) void processNext();
    }
  }, [voice, tryPlay]);

  const enqueue = useCallback(
    (text: string) => {
      if (resetRequestedRef.current) return;
      const abortCtrl = new AbortController();
      pendingTextsRef.current.push({ text, abortCtrl });
      void processNext();
    },
    [processNext],
  );

  const reset = useCallback(() => {
    resetRequestedRef.current = true;

    currentAbortCtrlRef.current?.abort();
    for (const item of pendingTextsRef.current) item.abortCtrl.abort();
    pendingTextsRef.current = [];

    for (const url of audioQueueRef.current) URL.revokeObjectURL(url);
    audioQueueRef.current = [];

    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = '';
      audioRef.current.onended = null;
    }

    isPlayingRef.current = false;
    isConvertingRef.current = false;
    setIsPlaying(false);

    resetRequestedRef.current = false;
  }, [audioRef]);

  return { enqueue, reset, isPlaying };
}
