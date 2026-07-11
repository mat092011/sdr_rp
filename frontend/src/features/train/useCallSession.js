import { useState, useRef, useCallback } from 'react';
import { aiApi } from '../../api/gateway';
const INITIAL_SESSION = {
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
};
export function useCallSession() {
    const [session, setSession] = useState(INITIAL_SESSION);
    const sessionRef = useRef(INITIAL_SESSION);
    sessionRef.current = session;
    const [error, setError] = useState(null);
    const startCall = useCallback((config) => {
        setError(null);
        setSession({
            callType: config.callType,
            persona: config.persona,
            language: config.language,
            difficulty: config.difficulty,
            transcript: [],
            warmthScore: 5,
            turnIndex: 0,
            state: 'active',
            startedAt: Date.now(),
        });
    }, []);
    const initiateCall = useCallback(async (config) => {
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
        });
        try {
            const chatResult = await aiApi.chat({
                callType: config.callType,
                persona: config.persona,
                language: config.language,
                difficulty: config.difficulty,
                history: [],
                userMessage: '[CALL_CONNECTED]',
                turnIndex: 0,
                campaignContext: config.campaignContext,
            });
            const newWarmth = Math.min(10, Math.max(0, 5 + chatResult.warmthDelta));
            setSession((prev) => ({
                ...prev,
                transcript: [{ role: 'prospect', content: chatResult.prospectResponse, timestamp: Date.now() }],
                warmthScore: newWarmth,
                turnIndex: 1,
                state: 'active',
            }));
            return { prospectResponse: chatResult.prospectResponse };
        }
        catch (err) {
            const message = err instanceof Error ? err.message : 'GENERIC_ERROR';
            setError(message);
            setSession((prev) => ({ ...prev, state: 'active' }));
            throw err;
        }
    }, []);
    const submitTurn = useCallback(async (audioBlob) => {
        // Read session snapshot synchronously before any async work
        const { persona, callType, language, difficulty, transcript: prevTranscript, turnIndex, warmthScore, campaignContext } = sessionRef.current;
        if (!persona) {
            throw new Error('CALL_NOT_CONFIGURED');
        }
        setError(null);
        setSession((prev) => ({ ...prev, state: 'processing' }));
        try {
            // 1. Transcribe user audio
            const { text: userText } = await aiApi.transcribe(audioBlob);
            // 2. Add user turn to transcript
            const userTurn = {
                role: 'rep',
                content: userText,
                timestamp: Date.now(),
            };
            setSession((prev) => ({ ...prev, transcript: [...prev.transcript, userTurn] }));
            // 3. Build history for AI chat (all turns before this one)
            const history = prevTranscript.map((turn) => ({
                role: turn.role === 'rep' ? 'user' : 'assistant',
                content: turn.content,
            }));
            // 4. Call AI chat
            const chatResult = await aiApi.chat({
                callType: callType ?? 'cold_call',
                persona,
                language,
                difficulty,
                history,
                userMessage: userText,
                turnIndex,
                campaignContext,
            });
            // 5. Add prospect turn and update warmth
            const prospectTurn = {
                role: 'prospect',
                content: chatResult.prospectResponse,
                timestamp: Date.now(),
            };
            const newWarmth = Math.min(10, Math.max(0, warmthScore + chatResult.warmthDelta));
            setSession((prev) => ({
                ...prev,
                transcript: [...prev.transcript, prospectTurn],
                warmthScore: newWarmth,
                turnIndex: prev.turnIndex + 1,
            }));
            // 6. TTS for prospect response
            const ttsBlob = await aiApi.tts(chatResult.prospectResponse);
            setSession((prev) => ({ ...prev, state: 'active' }));
            return { audioBlob: ttsBlob, prospectResponse: chatResult.prospectResponse };
        }
        catch (err) {
            const message = err instanceof Error ? err.message : 'GENERIC_ERROR';
            setError(message);
            setSession((prev) => ({ ...prev, state: 'active' }));
            throw err;
        }
    }, []);
    const endCall = useCallback(() => {
        setSession((prev) => ({ ...prev, state: 'completed' }));
    }, []);
    const reset = useCallback(() => {
        setSession(INITIAL_SESSION);
        setError(null);
    }, []);
    const appendUserTurn = useCallback((text) => {
        setSession((prev) => ({
            ...prev,
            transcript: [...prev.transcript, { role: 'rep', content: text, timestamp: Date.now() }],
        }));
    }, []);
    const appendProspectTurn = useCallback((text, warmthDelta) => {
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
    const setSessionError = useCallback((msg) => {
        setError(msg);
    }, []);
    return {
        session,
        sessionRef,
        error,
        startCall,
        initiateCall,
        submitTurn,
        endCall,
        reset,
        appendUserTurn,
        appendProspectTurn,
        setProcessing,
        setActive,
        setSessionError,
    };
}
