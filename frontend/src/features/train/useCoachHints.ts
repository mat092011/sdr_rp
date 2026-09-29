import { useCallback, useEffect, useRef, useState } from 'react';
import { aiApi } from '../../api/gateway';
import type { CallType, TranscriptTurn } from '../../types';

export interface CoachHint {
  id: string;
  text: string;
  at: number;
}

export interface HintRequest {
  callType: CallType;
  uiLanguage: string;
  transcript: Pick<TranscriptTurn, 'role' | 'content'>[];
  campaignId?: string;
  // E15 — so the hint's usage row carries the call's A/B arms.
  callSessionId?: string;
}

/**
 * The live coach — one tip beside the phone while the call runs.
 *
 * The gateway owns the interval (`AI_COACH_HINT_MIN_INTERVAL_MS`) and refuses anything early; this
 * gate exists only to skip a round trip we already know will be refused, which is why the two numbers
 * being the same matters less than the server's being authoritative. Before 2026-09-22 the client
 * number *was* the throttle, which made it a suggestion.
 */
export const MIN_HINT_INTERVAL_MS = 20_000;
const MAX_HINTS = 10;

export function useCoachHints() {
  const [hints, setHints] = useState<CoachHint[]>([]);
  const [hintsEnabled, setHintsEnabled] = useState(true);
  const lastRequestedAtRef = useRef(0);
  const inFlightRef = useRef<AbortController | null>(null);
  const hintCountRef = useRef(0);
  // The toggle is read inside an async callback that outlives the render it was created in, so the
  // request path reads the ref rather than the state it closed over.
  const enabledRef = useRef(hintsEnabled);
  enabledRef.current = hintsEnabled;

  const requestHint = useCallback(async (input: HintRequest) => {
    if (!enabledRef.current) return;
    // Single flight: a second exchange completing while the first hint is still in the air would
    // give the rep two tips at once, and the newer one is the only one worth reading anyway.
    if (inFlightRef.current) return;
    const now = Date.now();
    if (now - lastRequestedAtRef.current < MIN_HINT_INTERVAL_MS) return;
    lastRequestedAtRef.current = now;

    const controller = new AbortController();
    inFlightRef.current = controller;
    try {
      const response = await aiApi.coachHint(input, controller.signal);
      if (controller.signal.aborted) return;
      if (response.throttled) {
        // The server refused: align this client's clock with its answer rather than letting the two
        // drift into a request-per-turn pattern that is refused every time.
        lastRequestedAtRef.current = Date.now() + (response.retryInMs ?? 0) - MIN_HINT_INTERVAL_MS;
        return;
      }
      if (!response.hint) return;
      hintCountRef.current += 1;
      setHints((current) => [...current, { id: crypto.randomUUID(), text: response.hint!, at: Date.now() }].slice(-MAX_HINTS));
    } catch {
      // A hint is a passenger. A failed one leaves the existing list alone, sets no error, and is
      // simply replaced by the next exchange's — the rep must never learn that this went wrong.
    } finally {
      if (inFlightRef.current === controller) inFlightRef.current = null;
    }
  }, []);

  const reset = useCallback(() => {
    inFlightRef.current?.abort();
    inFlightRef.current = null;
    lastRequestedAtRef.current = 0;
    hintCountRef.current = 0;
    setHints([]);
  }, []);

  useEffect(() => () => inFlightRef.current?.abort(), []);

  return {
    hints,
    hintsEnabled,
    setHintsEnabled,
    requestHint,
    reset,
    /** Read before `reset()` — the completion usage payload reports it (Phase 2 D2 precedent). */
    get hintCount() {
      return hintCountRef.current;
    },
  };
}
