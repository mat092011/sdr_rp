import { useState, useCallback } from 'react';
import { aiApi } from '../../api/gateway';
import type { CallType, Personality, TranscriptTurn } from '../../types';

export type CallState = 'idle' | 'setup' | 'active' | 'processing' | 'completed';

export interface CallConfig {
  callType: CallType;
  persona: {
    name: string;
    title: string;
    company: string;
    personality: Personality;
  };
  language: string;
}

export interface CallSession {
  callType: CallType | null;
  persona: CallConfig['persona'] | null;
  language: string;
  transcript: TranscriptTurn[];
  warmthScore: number;
  turnIndex: number;
  state: CallState;
  startedAt: number | null;
}

interface SubmitTurnResult {
  audioBlob: Blob;
  prospectResponse: string;
}

const INITIAL_SESSION: CallSession = {
  callType: null,
  persona: null,
  language: 'en',
  transcript: [],
  warmthScore: 5,
  turnIndex: 0,
  state: 'idle',
  startedAt: null,
};

export function useCallSession() {
  const [session, setSession] = useState<CallSession>(INITIAL_SESSION);
  const [error, setError] = useState<string | null>(null);

  const startCall = useCallback((config: CallConfig) => {
    setError(null);
    setSession({
      callType: config.callType,
      persona: config.persona,
      language: config.language,
      transcript: [],
      warmthScore: 5,
      turnIndex: 0,
      state: 'active',
      startedAt: Date.now(),
    });
  }, []);

  const submitTurn = useCallback(
    async (audioBlob: Blob): Promise<SubmitTurnResult> => {
      setError(null);
      setSession((prev) => ({ ...prev, state: 'processing' }));

      try {
        // 1. Transcribe user audio
        const { text: userText } = await aiApi.transcribe(audioBlob);

        // 2. Build updated transcript with user turn
        const userTurn: TranscriptTurn = {
          role: 'rep',
          content: userText,
          timestamp: Date.now(),
        };

        let updatedTranscript: TranscriptTurn[] = [];
        let currentPersona: CallConfig['persona'] | null = null;
        let currentCallType: CallType = 'cold_call';
        let currentLanguage = 'en';
        let currentTurnIndex = 0;
        let currentWarmth = 5;

        setSession((prev) => {
          updatedTranscript = [...prev.transcript, userTurn];
          currentPersona = prev.persona;
          currentCallType = prev.callType ?? 'cold_call';
          currentLanguage = prev.language;
          currentTurnIndex = prev.turnIndex;
          currentWarmth = prev.warmthScore;
          return { ...prev, transcript: updatedTranscript };
        });

        if (!currentPersona) {
          throw new Error('Call not configured');
        }

        // 3. Build history for AI chat (convert transcript to openai message format)
        const history = updatedTranscript.slice(0, -1).map((turn) => ({
          role: turn.role === 'rep' ? ('user' as const) : ('assistant' as const),
          content: turn.content,
        }));

        // 4. Call AI chat
        const chatResult = await aiApi.chat({
          callType: currentCallType,
          persona: currentPersona,
          language: currentLanguage,
          history,
          userMessage: userText,
          turnIndex: currentTurnIndex,
        });

        // 5. Add prospect turn
        const prospectTurn: TranscriptTurn = {
          role: 'prospect',
          content: chatResult.prospectResponse,
          timestamp: Date.now(),
        };

        // 6. Update warmth, clamp to 0-10
        const newWarmth = Math.min(10, Math.max(0, currentWarmth + chatResult.warmthDelta));

        setSession((prev) => ({
          ...prev,
          transcript: [...prev.transcript, prospectTurn],
          warmthScore: newWarmth,
          turnIndex: prev.turnIndex + 1,
        }));

        // 7. TTS for prospect response
        const ttsBlob = await aiApi.tts(chatResult.prospectResponse);

        // 8. Set state back to active
        setSession((prev) => ({ ...prev, state: 'active' }));

        return { audioBlob: ttsBlob, prospectResponse: chatResult.prospectResponse };
      } catch (err) {
        const message = err instanceof Error ? err.message : 'An error occurred';
        setError(message);
        setSession((prev) => ({ ...prev, state: 'active' }));
        throw err;
      }
    },
    [],
  );

  const endCall = useCallback(() => {
    setSession((prev) => ({ ...prev, state: 'completed' }));
  }, []);

  const reset = useCallback(() => {
    setSession(INITIAL_SESSION);
    setError(null);
  }, []);

  return {
    session,
    error,
    startCall,
    submitTurn,
    endCall,
    reset,
  };
}
