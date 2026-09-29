import { useState, useRef, useCallback } from 'react';
import type { ExperimentArms } from '../../api/gateway';
import type { CallType, Difficulty, Gender, Personality, TranscriptTurn } from '../../types';

/**
 * E15 — the arms a call runs in when the gateway could not be asked (a failed reservation): the
 * behaviour before E15. Mirrors DEFAULT_EXPERIMENT_ARMS in the gateway's experiment-arms service.
 */
export const DEFAULT_EXPERIMENT_ARMS: ExperimentArms = { fillers: 'on' };

export type CallState = 'idle' | 'setup' | 'active' | 'processing' | 'completed';

export interface CampaignContext {
  productName?: string | null;
  productDescription?: string | null;
  painPoints?: string[];
  icp?: { industries?: string[]; companySizes?: string[]; titles?: string[]; geographies?: string[] };
  userNotes?: string | null;
}

export interface CallConfig {
  callType: CallType;
  persona: {
    name: string;
    title: string;
    company: string;
    personality?: Personality;
    gender?: Gender;
  };
  language: string;
  difficulty: Difficulty;
  campaignContext?: CampaignContext;
  campaignId?: string;
}

// Payload to restart a call mid-conversation (e.g. "Practice now" from a report). The prior
// transcript is seeded as context; the call lands directly in the active state awaiting the
// rep's next line — no fresh opener.
export interface ResumePayload {
  callType: CallType;
  persona: CallConfig['persona'];
  language: string;
  difficulty: Difficulty;
  transcript: TranscriptTurn[];
  warmthScore: number;
  campaignId?: string;
}

export interface CallSession {
  callType: CallType | null;
  persona: CallConfig['persona'] | null;
  language: string;
  difficulty: Difficulty;
  transcript: TranscriptTurn[];
  warmthScore: number;
  turnIndex: number;
  state: CallState;
  startedAt: number | null;
  /** Frozen when the call ends, so the summary screen reports a duration instead of a live clock. */
  endedAt: number | null;
  campaignContext?: CampaignContext;
  campaignId?: string;
  // Phase E — the reserved call session. Every TTS/asset request quotes the id so the gateway can resolve
  // the engine pinned for this call; `audioTier` is the tier the rep actually got (HD vs Standard) once
  // admission control ran. Both stay undefined if the reservation failed — the call then behaves exactly
  // as it did before Phase E, on the globally configured engine.
  callSessionId?: string;
  audioTier?: 'hd' | 'standard';
  // E15 — the A/B arms the gateway pinned on this call. Undefined until the reservation settles, and
  // anything that depends on an arm waits for it: acting before would spend an `off` call's requests.
  arms?: ExperimentArms;
}

const INITIAL_SESSION: CallSession = {
  callType: null,
  persona: null,
  language: 'en',
  difficulty: 2,
  transcript: [],
  warmthScore: 5,
  turnIndex: 0,
  state: 'idle',
  startedAt: null,
  endedAt: null,
  campaignContext: undefined,
  callSessionId: undefined,
  audioTier: undefined,
  arms: undefined,
};

export function useCallSession() {
  const [session, setSession] = useState<CallSession>(INITIAL_SESSION);
  const sessionRef = useRef<CallSession>(INITIAL_SESSION);
  sessionRef.current = session;
  const [error, setError] = useState<string | null>(null);

  // Populate the session from config before streaming the opener. State is set to
  // 'processing'; the opener prospect turn is appended later via appendProspectTurn.
  const configureSession = useCallback((config: CallConfig) => {
    setError(null);
    setSession({
      callType: config.callType,
      persona: config.persona,
      language: config.language,
      difficulty: config.difficulty,
      transcript: [],
      warmthScore: 5,
      turnIndex: 0,
      state: 'processing',
      startedAt: Date.now(),
      endedAt: null,
      campaignContext: config.campaignContext,
      campaignId: config.campaignId,
      callSessionId: undefined,
      audioTier: undefined,
      arms: undefined,
    });
  }, []);

  // Record the channel reservation returned by POST /ai/call-session/start. Kept separate from
  // configureSession so the engine pin can be attached to a resumed call too, which never configures.
  // A failed reservation still settles the arms — to DEFAULT_EXPERIMENT_ARMS — with no id or tier.
  const applyReservation = useCallback(
    (reservation: { callSessionId?: string; audioTier?: 'hd' | 'standard'; arms: ExperimentArms }) => {
      setSession((prev) => ({
        ...prev,
        callSessionId: reservation.callSessionId,
        audioTier: reservation.audioTier,
        arms: reservation.arms,
      }));
    },
    [],
  );

  // Seed the session from a prior call's transcript and jump straight into an active call.
  // turnIndex = number of prospect turns already in the prefix (matches the live counter, which
  // increments per prospect reply). campaignContext is supplied by the caller (rebuilt from the
  // campaignId query) since it isn't part of the persisted payload.
  const resumeSession = useCallback((payload: ResumePayload, campaignContext?: CampaignContext) => {
    setError(null);
    const prospectTurns = payload.transcript.filter((turn) => turn.role === 'prospect').length;
    setSession({
      callType: payload.callType,
      persona: payload.persona,
      language: payload.language,
      difficulty: payload.difficulty,
      transcript: payload.transcript,
      warmthScore: payload.warmthScore,
      turnIndex: prospectTurns,
      state: 'active',
      startedAt: Date.now(),
      endedAt: null,
      campaignContext,
      campaignId: payload.campaignId,
    });
  }, []);

  const endCall = useCallback(() => {
    setSession((prev) => ({ ...prev, state: 'completed', endedAt: Date.now() }));
  }, []);

  const reset = useCallback(() => {
    setSession(INITIAL_SESSION);
    setError(null);
  }, []);

  const appendUserTurn = useCallback((text: string) => {
    setSession((prev) => ({
      ...prev,
      transcript: [...prev.transcript, { role: 'rep', content: text, timestamp: Date.now() }],
    }));
  }, []);

  const appendProspectTurn = useCallback((text: string, warmthDelta: number) => {
    setSession((prev) => ({
      ...prev,
      transcript: [...prev.transcript, { role: 'prospect', content: text, timestamp: Date.now() }],
      warmthScore: Math.min(10, Math.max(0, prev.warmthScore + warmthDelta)),
      turnIndex: prev.turnIndex + 1,
    }));
  }, []);

  const setProcessing = useCallback(() => {
    setSession((prev) => ({ ...prev, state: 'processing' }));
  }, []);

  const setActive = useCallback(() => {
    setSession((prev) => ({ ...prev, state: 'active' }));
  }, []);

  const setSessionError = useCallback((msg: string | null) => {
    setError(msg);
  }, []);

  return {
    session,
    sessionRef,
    error,
    configureSession,
    applyReservation,
    resumeSession,
    endCall,
    reset,
    appendUserTurn,
    appendProspectTurn,
    setProcessing,
    setActive,
    setSessionError,
  };
}
