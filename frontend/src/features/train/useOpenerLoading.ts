import { useEffect, useRef, useState, useCallback } from 'react';

/**
 * Manages the "opener loading" gap. The opener's LLM text can finish well before its TTS audio
 * arrives, so we keep a loader up from Start until the audio actually begins playing.
 *
 * - `startOpenerLoading()` — show the loader (call on Start).
 * - `armWatchdog()` — safety net: drop the loader after 8s if TTS never yields audio.
 * - `stopOpenerLoading()` — clear loader + watchdog (call on error / end call).
 * - The loader auto-clears (and cancels the watchdog) the moment `isPlaying` flips true.
 */
export function useOpenerLoading(isPlaying: boolean) {
  const [openerLoading, setOpenerLoading] = useState(false);
  const watchdogRef = useRef<number | null>(null);

  const clearWatchdog = useCallback(() => {
    if (watchdogRef.current) {
      clearTimeout(watchdogRef.current);
      watchdogRef.current = null;
    }
  }, []);

  const startOpenerLoading = useCallback(() => setOpenerLoading(true), []);

  const armWatchdog = useCallback(() => {
    clearWatchdog();
    watchdogRef.current = window.setTimeout(() => setOpenerLoading(false), 8000);
  }, [clearWatchdog]);

  const stopOpenerLoading = useCallback(() => {
    setOpenerLoading(false);
    clearWatchdog();
  }, [clearWatchdog]);

  // Opener audio started → drop the loader and cancel the safety watchdog.
  useEffect(() => {
    if (isPlaying) stopOpenerLoading();
  }, [isPlaying, stopOpenerLoading]);

  return { openerLoading, startOpenerLoading, armWatchdog, stopOpenerLoading };
}
