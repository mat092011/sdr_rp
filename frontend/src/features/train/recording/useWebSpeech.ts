import { useRef, useCallback } from 'react';

// --- Minimal Web Speech API typings (not in lib.dom for all TS versions) ---
interface SpeechRecognitionResult {
  isFinal: boolean;
  [index: number]: { transcript: string } | undefined;
}
interface SpeechRecognitionResultList {
  length: number;
  [index: number]: SpeechRecognitionResult | undefined;
}
interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: SpeechRecognitionResultList;
}
interface SpeechRecognitionErrorEventLike extends Event {
  error: string;
  message?: string;
}
interface SpeechRecognitionLike extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}
interface SpeechRecognitionCtor {
  new (): SpeechRecognitionLike;
}

// Errors that won't recover by restarting — flag so onend stops the restart loop
// instead of hammering and freezing the page.
const FATAL_ERRORS = ['network', 'not-allowed', 'service-not-allowed', 'audio-capture', 'language-not-supported'];

interface WebSpeechCallbacks {
  // Called with the best-effort live text (final so far + interim) for UI display.
  onInterim: (text: string) => void;
  // Diagnostic status string (null = working/idle).
  onStatus: (status: string | null) => void;
  // Predicate: is the recorder still actively recording? Gates the onend restart loop.
  isActive: () => boolean;
}

/**
 * Client-side speech recognition via the Web Speech API (Chrome/Edge). It is the primary,
 * low-latency transcription source; when it produces nothing (network-blocked / unsupported)
 * the recorder falls back to chunked Whisper.
 *
 * `transcriptRef` holds the accumulated FINAL transcript (read on stop).
 * `isWorkingRef` is true once it has produced any result, so the Whisper interim fallback
 * can suppress itself.
 */
export function useWebSpeech({ onInterim, onStatus, isActive }: WebSpeechCallbacks) {
  const recRef = useRef<SpeechRecognitionLike | null>(null);
  const transcriptRef = useRef<string>('');
  const fatalRef = useRef<boolean>(false);
  const isWorkingRef = useRef<boolean>(false);

  const stop = useCallback(() => {
    if (recRef.current) {
      recRef.current.onresult = null;
      recRef.current.onerror = null;
      recRef.current.onend = null;
      try {
        recRef.current.stop();
      } catch {
        /* ignore */
      }
      recRef.current = null;
    }
  }, []);

  const start = useCallback(
    (lang: string) => {
      transcriptRef.current = '';
      fatalRef.current = false;
      isWorkingRef.current = false;
      onStatus(null);

      const win = window as unknown as {
        SpeechRecognition?: SpeechRecognitionCtor;
        webkitSpeechRecognition?: SpeechRecognitionCtor;
      };
      const SpeechRecognitionClass = win.SpeechRecognition ?? win.webkitSpeechRecognition;
      if (!SpeechRecognitionClass) {
        onStatus('speech unsupported in this browser');
        return;
      }

      const rec = new SpeechRecognitionClass();
      rec.lang = lang;
      rec.continuous = true;
      rec.interimResults = true;

      rec.onresult = (event: SpeechRecognitionEventLike) => {
        onStatus(null); // got results → Web Speech working
        isWorkingRef.current = true; // suppress Whisper interim fallback
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          if (!result) continue;
          if (result.isFinal) {
            transcriptRef.current +=
              (transcriptRef.current ? ' ' : '') + (result[0]?.transcript ?? '');
          } else {
            interim += result[0]?.transcript ?? '';
          }
        }
        onInterim((transcriptRef.current ? transcriptRef.current + ' ' : '') + interim);
      };

      rec.onerror = (ev: SpeechRecognitionErrorEventLike) => {
        // Surface the reason so we know why live transcription falls back to Whisper.
        console.warn('[SpeechRecognition] error:', ev.error, ev.message ?? '');
        onStatus(`speech error: ${ev.error}`);
        if (FATAL_ERRORS.includes(ev.error)) fatalRef.current = true;
      };

      rec.onend = () => {
        // Restart only if still recording AND no fatal error (avoid crash loop).
        if (!fatalRef.current && isActive()) {
          try {
            rec.start();
          } catch {
            /* ignore */
          }
        }
      };

      try {
        rec.start();
      } catch (e) {
        console.warn('[SpeechRecognition] start threw:', e);
        onStatus(`speech start failed: ${e instanceof Error ? e.name : 'unknown'}`);
      }
      recRef.current = rec;
    },
    [onInterim, onStatus, isActive],
  );

  return { start, stop, transcriptRef, isWorkingRef };
}
