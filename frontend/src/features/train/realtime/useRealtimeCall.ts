import { useCallback, useRef, useState, type RefObject } from 'react';
import { aiApi } from '../../../api/gateway';
import type { CallConfig, CallSession } from '../useCallSession';

const WARMTH_DELTA_RE = /WARMTH_DELTA:\s*[-+]?\d+/g;
const MAX_RECONNECTS = 1;

export interface RealtimeUsage {
  tokensIn: number;
  tokensOut: number;
  model?: string;
  durationMs: number;
  mode: 'realtime';
}

interface RealtimeCallOptions {
  audioRef: RefObject<HTMLAudioElement | null>;
  sessionRef: RefObject<CallSession>;
  appendUserTurn: (text: string) => void;
  appendProspectTurn: (text: string, warmthDelta: number) => void;
  applyWarmthDelta: (delta: number) => void;
  setActive: () => void;
  setProcessing: () => void;
  onFatal: () => void;
}

type RealtimeEvent = {
  type?: string;
  delta?: string;
  transcript?: string;
  name?: string;
  call_id?: string;
  arguments?: string;
  response?: { usage?: { input_tokens?: number; output_tokens?: number }; model?: string };
  error?: { message?: string };
};

function stripWarmthDelta(text: string): string {
  return text.replace(WARMTH_DELTA_RE, '').trim();
}

export function useRealtimeCall(options: RealtimeCallOptions) {
  const [isRealtimeActive, setIsRealtimeActive] = useState(false);
  const [hasRealtimeSession, setHasRealtimeSession] = useState(false);
  const [streamingContent, setStreamingContent] = useState('');
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const dcRef = useRef<RTCDataChannel | null>(null);
  const micRef = useRef<MediaStream | null>(null);
  const configRef = useRef<CallConfig | null>(null);
  const reconnectsRef = useRef(0);
  const stoppedRef = useRef(false);
  const startedAtRef = useRef<number | null>(null);
  const usageRef = useRef<RealtimeUsage>({ tokensIn: 0, tokensOut: 0, durationMs: 0, mode: 'realtime' });
  const prospectTextRef = useRef('');

  const teardown = useCallback(() => {
    dcRef.current?.close();
    dcRef.current = null;
    pcRef.current?.close();
    pcRef.current = null;
    micRef.current?.getTracks().forEach((track) => track.stop());
    micRef.current = null;
  }, []);

  const connect = useCallback(async (config: CallConfig, reconnecting: boolean) => {
    const session = options.sessionRef.current;
    const history = reconnecting ? session.transcript.map((turn) => ({
      role: turn.role === 'rep' ? 'user' as const : 'assistant' as const,
      content: turn.content,
    })) : [];
    const mint = await aiApi.createRealtimeSession({
      ...config,
      currentWarmth: reconnecting ? session.warmthScore : 5,
      history: reconnecting ? history : undefined,
    });
    usageRef.current.model = mint.model;

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true },
    });
    const pc = new RTCPeerConnection();
    const dc = pc.createDataChannel('oai-events');
    pcRef.current = pc;
    dcRef.current = dc;
    micRef.current = stream;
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
        teardown();
        void connect(configRef.current, true).catch(() => {
          setIsRealtimeActive(false);
          options.onFatal();
        });
      } else {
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
      if (event.type === 'conversation.item.input_audio_transcription.completed' && event.transcript) {
        options.appendUserTurn(event.transcript);
      } else if (event.type === 'response.output_audio_transcript.delta' && event.delta) {
        prospectTextRef.current += event.delta;
        setStreamingContent(stripWarmthDelta(prospectTextRef.current));
      } else if (event.type === 'response.output_audio_transcript.done') {
        const text = stripWarmthDelta(event.transcript ?? prospectTextRef.current);
        if (text) options.appendProspectTurn(text, 0);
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
        options.setProcessing();
      } else if (event.type === 'input_audio_buffer.speech_stopped') {
        options.setProcessing();
      } else if (event.type === 'response.done') {
        usageRef.current.tokensIn += event.response?.usage?.input_tokens ?? 0;
        usageRef.current.tokensOut += event.response?.usage?.output_tokens ?? 0;
        usageRef.current.model = event.response?.model ?? usageRef.current.model;
        options.setActive();
      } else if (event.type === 'error') {
        retryOrFail();
      }
    };
    pc.onconnectionstatechange = () => {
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
  }, [options, teardown]);

  const start = useCallback(async (config: CallConfig) => {
    stoppedRef.current = false;
    reconnectsRef.current = 0;
    configRef.current = config;
    startedAtRef.current = Date.now();
    usageRef.current = { tokensIn: 0, tokensOut: 0, durationMs: 0, mode: 'realtime' };
    prospectTextRef.current = '';
    setStreamingContent('');
    await connect(config, false);
    setIsRealtimeActive(true);
    setHasRealtimeSession(true);
  }, [connect]);

  const stop = useCallback((): RealtimeUsage => {
    stoppedRef.current = true;
    teardown();
    setIsRealtimeActive(false);
    const usage = {
      ...usageRef.current,
      durationMs: startedAtRef.current ? Date.now() - startedAtRef.current : 0,
      mode: 'realtime' as const,
    };
    startedAtRef.current = null;
    setHasRealtimeSession(false);
    return usage;
  }, [teardown]);

  return { start, stop, isRealtimeActive, hasRealtimeSession, streamingContent };
}
