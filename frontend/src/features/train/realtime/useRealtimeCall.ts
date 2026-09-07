import { useCallback, useRef, useState, type RefObject } from 'react';
import { aiApi } from '../../../api/gateway';
import type { CallConfig, CallSession } from '../useCallSession';
import type { RealtimePhase } from '../connectionState';

const WARMTH_DELTA_RE = /WARMTH_DELTA:\s*[-+]?\d+/g;
const MAX_RECONNECTS = 1;

export interface CoachHint {
  id: string;
  text: string;
  at: number;
}

export interface RealtimeUsage {
  tokensIn: number;
  tokensOut: number;
  model?: string;
  durationMs: number;
  mode: 'realtime';
  hintCount: number;
}

interface RealtimeCallOptions {
  audioRef: RefObject<HTMLAudioElement | null>;
  sessionRef: RefObject<CallSession>;
  appendUserTurn: (text: string) => void;
  appendProspectTurn: (text: string, warmthDelta: number) => void;
  applyWarmthDelta: (delta: number) => void;
  setActive: () => void;
  uiLanguage: string;
  onFatal: () => void;
}

type RealtimeEvent = {
  type?: string;
  delta?: string;
  text?: string;
  transcript?: string;
  name?: string;
  call_id?: string;
  response_id?: string;
  arguments?: string;
  response?: {
    id?: string;
    metadata?: { kind?: string };
    usage?: { input_tokens?: number; output_tokens?: number };
    model?: string;
  };
  error?: { message?: string };
};

type HintConfig = { enabled: boolean; instructions?: string; minIntervalMs?: number };

function stripWarmthDelta(text: string): string {
  return text.replace(WARMTH_DELTA_RE, '').trim();
}

export function useRealtimeCall(options: RealtimeCallOptions) {
  const [isRealtimeActive, setIsRealtimeActive] = useState(false);
  /**
   * What the peer connection is doing, for the phone's connection state (§2.4 item 5).
   *
   * The peer already knew all of this — `onconnectionstatechange` was read for exactly one value
   * (`failed`) and the rest was discarded. Reporting it costs nothing and is the difference between
   * a phone that says "reconnecting" and one that says nothing while the rep keeps talking.
   */
  const [realtimePhase, setRealtimePhase] = useState<RealtimePhase | null>(null);
  const [hasRealtimeSession, setHasRealtimeSession] = useState(false);
  const [streamingContent, setStreamingContent] = useState('');
  const [speaking, setSpeaking] = useState({ user: false, prospect: false });
  const [hints, setHints] = useState<CoachHint[]>([]);
  const [hintsEnabled, setHintsEnabled] = useState(true);
  // The data-channel onmessage closure is created once per connection; it must read the
  // toggle through a ref or a mid-call "Hide coach" would never take effect.
  const hintsEnabledRef = useRef(true);
  hintsEnabledRef.current = hintsEnabled;
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const dcRef = useRef<RTCDataChannel | null>(null);
  const micRef = useRef<MediaStream | null>(null);
  /**
   * Mute for the Realtime lane. There is no recorder here to disarm — the mic track is on the peer
   * connection and the model listens to it continuously — so `enabled = false` is the whole
   * mechanism: the track keeps flowing and carries silence, and the WebRTC session never learns it
   * was interrupted. Stopping the track instead would need renegotiation to undo.
   */
  const mutedRef = useRef(false);
  const setMuted = useCallback((muted: boolean) => {
    mutedRef.current = muted;
    micRef.current?.getAudioTracks().forEach((track) => {
      track.enabled = !muted;
    });
  }, []);
  const configRef = useRef<CallConfig | null>(null);
  const reconnectsRef = useRef(0);
  const stoppedRef = useRef(false);
  const startedAtRef = useRef<number | null>(null);
  const usageRef = useRef<RealtimeUsage>({
    tokensIn: 0,
    tokensOut: 0,
    durationMs: 0,
    mode: 'realtime',
    hintCount: 0,
  });
  const prospectTextRef = useRef('');
  const hintConfigRef = useRef<HintConfig | null>(null);
  const coachResponseIdsRef = useRef(new Set<string>());
  const hintTextRef = useRef('');
  const lastHintAtRef = useRef(0);
  const hintPendingRef = useRef(false);
  const prospectResponseActiveRef = useRef(false);

  const teardown = useCallback(() => {
    dcRef.current?.close();
    dcRef.current = null;
    pcRef.current?.close();
    pcRef.current = null;
    micRef.current?.getTracks().forEach((track) => track.stop());
    micRef.current = null;
    setSpeaking({ user: false, prospect: false });
  }, []);

  const requestHint = useCallback((dc: RTCDataChannel) => {
    const hintConfig = hintConfigRef.current;
    const minIntervalMs = hintConfig?.minIntervalMs ?? 0;
    if (!hintConfig?.enabled || !hintConfig.instructions || !hintsEnabledRef.current || dc.readyState !== 'open') return;
    if (Date.now() - lastHintAtRef.current < minIntervalMs) return;
    if (prospectResponseActiveRef.current) {
      hintPendingRef.current = true;
      return;
    }
    hintPendingRef.current = false;
    lastHintAtRef.current = Date.now();
    dc.send(JSON.stringify({
      type: 'response.create',
      response: {
        conversation: 'none',
        metadata: { kind: 'coach_hint' },
        output_modalities: ['text'],
        instructions: hintConfig.instructions,
      },
    }));
  }, []);

  const connect = useCallback(async (config: CallConfig, reconnecting: boolean) => {
    coachResponseIdsRef.current = new Set();
    hintTextRef.current = '';
    prospectResponseActiveRef.current = false;
    hintPendingRef.current = false;
    const session = options.sessionRef.current;
    const history = reconnecting ? session.transcript.map((turn) => ({
      role: turn.role === 'rep' ? 'user' as const : 'assistant' as const,
      content: turn.content,
    })) : [];
    const mint = await aiApi.createRealtimeSession({
      ...config,
      uiLanguage: options.uiLanguage,
      currentWarmth: reconnecting ? session.warmthScore : 5,
      history: reconnecting ? history : undefined,
    });
    usageRef.current.model = mint.model;
    hintConfigRef.current = mint.coachHints?.enabled ? mint.coachHints : null;

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true },
    });
    const pc = new RTCPeerConnection();
    const dc = pc.createDataChannel('oai-events');
    pcRef.current = pc;
    dcRef.current = dc;
    micRef.current = stream;
    // The lane is reconnected on failure, and a reconnect opens a new microphone. Re-applying the
    // flag here is what stops a dropped call from coming back un-muted.
    if (mutedRef.current) stream.getAudioTracks().forEach((track) => { track.enabled = false; });
    stream.getTracks().forEach((track) => pc.addTrack(track, stream));
    pc.ontrack = (event) => {
      const [remoteStream] = event.streams;
      if (options.audioRef.current && remoteStream) {
        options.audioRef.current.srcObject = remoteStream;
        void options.audioRef.current.play().catch(() => {});
      }
    };
    const retryOrFail = () => {
      if (stoppedRef.current) return;
      if (reconnectsRef.current < MAX_RECONNECTS && configRef.current) {
        reconnectsRef.current += 1;
        setRealtimePhase('interrupted');
        teardown();
        void connect(configRef.current, true).catch(() => {
          setRealtimePhase('failed');
          setIsRealtimeActive(false);
          options.onFatal();
        });
      } else {
        setRealtimePhase('failed');
        teardown();
        setIsRealtimeActive(false);
        options.onFatal();
      }
    };
    dc.onopen = () => {
      dc.send(JSON.stringify({ type: 'response.create' }));
      options.setActive();
    };
    dc.onmessage = (message) => {
      let event: RealtimeEvent;
      try {
        event = JSON.parse(String(message.data)) as RealtimeEvent;
      } catch {
        return;
      }
      if (event.type === 'conversation.item.input_audio_transcription.completed') {
        if (event.transcript) {
          options.appendUserTurn(event.transcript);
          requestHint(dc);
        } else {
          // Dropping an empty rep transcription is expected occasionally, but a run of these is
          // how a realtime call ends up with no rep turns and an unusable coach report.
          console.warn('[train:realtime] rep transcription arrived empty — turn dropped');
        }
      } else if (event.type === 'response.created') {
        const responseId = event.response?.id;
        if (event.response?.metadata?.kind === 'coach_hint' && responseId) {
          coachResponseIdsRef.current.add(responseId);
          hintTextRef.current = '';
        } else {
          prospectResponseActiveRef.current = true;
        }
      } else if (event.type === 'response.output_text.delta'
        && event.response_id
        && coachResponseIdsRef.current.has(event.response_id)
        && event.delta) {
        hintTextRef.current += event.delta;
      } else if (event.type === 'response.output_text.done'
        && event.response_id
        && coachResponseIdsRef.current.has(event.response_id)) {
        const text = (event.text ?? hintTextRef.current).trim();
        if (text) {
          setHints((current) => [...current, { id: event.response_id!, text, at: Date.now() }].slice(-10));
        }
        hintTextRef.current = '';
      } else if (event.type === 'response.output_audio_transcript.delta' && event.delta) {
        prospectTextRef.current += event.delta;
        setStreamingContent(stripWarmthDelta(prospectTextRef.current));
      } else if (event.type === 'response.output_audio_transcript.done') {
        const text = stripWarmthDelta(event.transcript ?? prospectTextRef.current);
        if (text) options.appendProspectTurn(text, 0);
        else console.warn('[train:realtime] prospect transcript.done arrived empty — turn dropped');
        prospectTextRef.current = '';
        setStreamingContent('');
      } else if (event.type === 'response.function_call_arguments.done' && event.name === 'report_warmth') {
        let delta = 0;
        try {
          delta = Number((JSON.parse(event.arguments ?? '{}') as { delta?: number }).delta ?? 0);
        } catch {
          // The function output still acknowledges malformed arguments so the model can continue.
        }
        options.applyWarmthDelta(Math.max(-3, Math.min(3, Number.isFinite(delta) ? delta : 0)));
        if (event.call_id && dc.readyState === 'open') {
          dc.send(JSON.stringify({
            type: 'conversation.item.create',
            item: { type: 'function_call_output', call_id: event.call_id, output: JSON.stringify({ accepted: true }) },
          }));
        }
      } else if (event.type === 'input_audio_buffer.speech_started') {
        setSpeaking((current) => ({ ...current, user: true }));
      } else if (event.type === 'input_audio_buffer.speech_stopped') {
        setSpeaking((current) => ({ ...current, user: false }));
      } else if (event.type === 'output_audio_buffer.started') {
        setSpeaking((current) => ({ ...current, prospect: true }));
      } else if (event.type === 'output_audio_buffer.stopped' || event.type === 'output_audio_buffer.cleared') {
        setSpeaking((current) => ({ ...current, prospect: false }));
      } else if (event.type === 'response.done') {
        usageRef.current.tokensIn += event.response?.usage?.input_tokens ?? 0;
        usageRef.current.tokensOut += event.response?.usage?.output_tokens ?? 0;
        usageRef.current.model = event.response?.model ?? usageRef.current.model;
        const responseId = event.response?.id;
        if (responseId && coachResponseIdsRef.current.has(responseId)) {
          coachResponseIdsRef.current.delete(responseId);
          usageRef.current.hintCount += 1;
          if (hintPendingRef.current && !prospectResponseActiveRef.current) requestHint(dc);
        } else {
          prospectResponseActiveRef.current = false;
          options.setActive();
          if (hintPendingRef.current) requestHint(dc);
        }
      } else if (event.type === 'error') {
        retryOrFail();
      }
    };
    pc.onconnectionstatechange = () => {
      // `disconnected` is recoverable and often does recover on its own — ICE says the path went
      // quiet, not that it is gone. Reported so the phone can show it, but deliberately NOT a
      // trigger for `retryOrFail`: tearing the peer down on every transient blip would turn a
      // half-second of packet loss into a full reconnect.
      if (pc.connectionState === 'disconnected') setRealtimePhase('interrupted');
      if (pc.connectionState === 'connected') setRealtimePhase('connected');
      if (pc.connectionState === 'failed') retryOrFail();
    };
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    const answer = await fetch(`https://api.openai.com/v1/realtime/calls?model=${encodeURIComponent(mint.model)}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${mint.clientSecret}`, 'Content-Type': 'application/sdp' },
      body: offer.sdp,
    });
    if (!answer.ok) throw new Error('Realtime SDP exchange failed');
    await pc.setRemoteDescription({ type: 'answer', sdp: await answer.text() });
  }, [options, requestHint, teardown]);

  const start = useCallback(async (config: CallConfig) => {
    stoppedRef.current = false;
    reconnectsRef.current = 0;
    configRef.current = config;
    startedAtRef.current = Date.now();
    usageRef.current = {
      tokensIn: 0,
      tokensOut: 0,
      durationMs: 0,
      mode: 'realtime',
      hintCount: 0,
    };
    prospectTextRef.current = '';
    hintConfigRef.current = null;
    lastHintAtRef.current = 0;
    setHints([]);
    setSpeaking({ user: false, prospect: false });
    setStreamingContent('');
    setRealtimePhase('connecting');
    try {
      await connect(config, false);
    } catch (error) {
      // The caller falls back to the HTTP lane on a throw. Marked failed rather than left on
      // 'connecting', or the phone would show a handshake that is never going to complete.
      setRealtimePhase('failed');
      throw error;
    }
    setRealtimePhase('connected');
    setIsRealtimeActive(true);
    setHasRealtimeSession(true);
  }, [connect]);

  const stop = useCallback((): RealtimeUsage => {
    stoppedRef.current = true;
    // Diagnostic: a realtime call that ends with no rep turns produces an unusable coach report.
    // Logging it makes silent transcription-event loss (e.g. coach-hint response.create contention)
    // debuggable from the browser console instead of surfacing only as a downstream coach error.
    const endTranscript = options.sessionRef.current.transcript;
    if (!endTranscript.some((turn) => turn.role === 'rep' && turn.content.trim().length > 0)) {
      console.warn(
        `[train:realtime] call ended with no rep turns (${endTranscript.length} total turns) — coach report will be unavailable`,
      );
    }
    teardown();
    setIsRealtimeActive(false);
    setRealtimePhase(null);
    const usage = {
      ...usageRef.current,
      durationMs: startedAtRef.current ? Date.now() - startedAtRef.current : 0,
      mode: 'realtime' as const,
    };
    startedAtRef.current = null;
    setHasRealtimeSession(false);
    return usage;
  }, [options.sessionRef, teardown]);

  return {
    start,
    stop,
    setMuted,
    isRealtimeActive,
    hasRealtimeSession,
    realtimePhase,
    streamingContent,
    speaking,
    hints,
    hintsEnabled,
    setHintsEnabled,
  };
}
