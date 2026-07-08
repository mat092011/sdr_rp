import { useState, useRef, useCallback } from 'react';
import type { CallType, Difficulty, Personality, TranscriptTurn } from '../../types';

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
  campaignContext?: CampaignContext;
  campaignId?: string;
  /** Barge-in activations this call — D2 telemetry for RMS-threshold tuning. */
  bargeInCount: number;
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
  campaignContext: undefined,
  bargeInCount: 0,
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
      campaignContext: config.campaignContext,
      campaignId: config.campaignId,
      bargeInCount: 0,
    });
  }, []);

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
      campaignContext,
      campaignId: payload.campaignId,
      bargeInCount: 0,
    });
  }, []);

  const endCall = useCallback(() => {
    setSession((prev) => ({ ...prev, state: 'completed' }));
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

  const incrementBargeIn = useCallback(() => {
    setSession((prev) => ({ ...prev, bargeInCount: prev.bargeInCount + 1 }));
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
    resumeSession,
    endCall,
    reset,
    appendUserTurn,
    appendProspectTurn,
    incrementBargeIn,
    setProcessing,
    setActive,
    setSessionError,
  };
}
