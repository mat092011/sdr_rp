import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';
import { aiApi, GatewayError } from '../../api/gateway';
import { createRealtimeConnection, type RealtimeConnection } from '../../lib/realtime/connection';
import { useAuth } from '../../contexts/AuthContext';
import { useAssistantStore } from './store';
import { executeAssistantTool } from './toolDispatcher';
import type { AssistantToolName } from './toolTypes';

type AssistantChatMessage = {
  role: 'user' | 'assistant' | 'tool';
  content: string;
  toolCallId?: string;
  toolCalls?: Array<{ id: string; name: string; arguments: string }>;
};

type RealtimeEvent = {
  type?: string; event_id?: string; item_id?: string; response_id?: string;
  transcript?: string; delta?: string; call_id?: string; name?: string; arguments?: string;
  error?: { message?: string }; response?: { id?: string };
};

export function useAssistantSession(audioRef: RefObject<HTMLAudioElement | null>) {
  const { t, i18n } = useTranslation('assistant');
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const status = useAssistantStore((state) => state.status);
  const mode = useAssistantStore((state) => state.mode);
  const connectionRef = useRef<RealtimeConnection | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const [micStream, setMicStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const assistantTextRef = useRef<Record<string, string>>({});
  const currentPathRef = useRef(location.pathname);
  const openingRef = useRef(false);
  const textHistoryRef = useRef<AssistantChatMessage[]>([]);
  currentPathRef.current = location.pathname;

  const releaseConnection = useCallback(() => {
    connectionRef.current?.close();
    connectionRef.current = null;
    remoteStreamRef.current = null;
    if (audioRef.current) audioRef.current.srcObject = null;
    setMicStream(null);
    setRemoteStream(null);
  }, [audioRef]);

  useEffect(() => {
    if (status === 'closed' || mode === 'text') releaseConnection();
  }, [mode, releaseConnection, status]);

  useEffect(() => () => {
    releaseConnection();
    useAssistantStore.getState().close();
  }, [releaseConnection]);

  useEffect(() => {
    if (mode !== 'voice' || status !== 'connecting' || openingRef.current) return;
    openingRef.current = true;
    let cancelled = false;

    const fail = (error: unknown) => {
      if (cancelled) return;
      releaseConnection();
      const store = useAssistantStore.getState();
      if (error instanceof GatewayError && error.statusCode === 409 && error.code === 'REALTIME_UNAVAILABLE') {
        store.setMode('text', `${t('error.unavailable')} ${t('notice.textFallback')}`);
      } else if (error instanceof DOMException && error.name === 'NotAllowedError') {
        store.setMode('text', `${t('error.micDenied')} ${t('notice.textFallback')}`);
      } else {
        store.setMode('text', `${t('error.generic')} ${t('notice.textFallback')}`);
      }
    };

    const connect = async () => {
      try {
        const session = await aiApi.createAssistantSession({
          language: i18n.language,
          context: { currentPage: currentPathRef.current, userName: user?.user_metadata?.full_name ?? user?.email },
        });
        if (cancelled || useAssistantStore.getState().mode !== 'voice') return;
        const connection = await createRealtimeConnection({
          ...session,
          onConnectionStateChange: (connectionState) => {
            if ((connectionState === 'failed' || connectionState === 'disconnected') && useAssistantStore.getState().mode === 'voice') {
              releaseConnection();
              useAssistantStore.getState().setMode('text', `${t('error.reconnect')} ${t('notice.textFallback')}`);
            }
          },
          onRemoteStream: (stream) => {
            remoteStreamRef.current = stream;
            setRemoteStream(stream);
            if (audioRef.current) {
              audioRef.current.srcObject = stream;
              void audioRef.current.play().catch(() => {});
            }
          },
          onEvent: async (event: RealtimeEvent) => {
            const store = useAssistantStore.getState();
            const setVoiceStatus = (next: 'listening' | 'thinking' | 'speaking') => {
              if (useAssistantStore.getState().mode === 'voice' && useAssistantStore.getState().status !== 'docked') store.setStatus(next);
            };
            if (event.type === 'connection.open') {
              store.setStatus('listening');
              connectionRef.current?.send({ type: 'response.create' });
            } else if (event.type === 'conversation.item.input_audio_transcription.completed' && event.transcript) {
              store.upsertTranscript({ id: event.item_id ?? event.event_id ?? crypto.randomUUID(), role: 'user', text: event.transcript, final: true });
            } else if (event.type === 'response.output_audio_transcript.delta' && event.delta) {
              const id = event.item_id ?? event.response_id ?? 'assistant-stream';
              const text = (assistantTextRef.current[id] ?? '') + event.delta;
              assistantTextRef.current[id] = text;
              store.upsertTranscript({ id, role: 'assistant', text, final: false });
              setVoiceStatus('speaking');
            } else if (event.type === 'response.output_audio_transcript.done') {
              const id = event.item_id ?? event.response_id ?? 'assistant-stream';
              store.finalizeTranscript(id, event.transcript ?? assistantTextRef.current[id]);
              delete assistantTextRef.current[id];
              setVoiceStatus('listening');
            } else if (event.type === 'input_audio_buffer.speech_started') {
              setVoiceStatus('listening');
            } else if (event.type === 'input_audio_buffer.speech_stopped') {
              setVoiceStatus('thinking');
            } else if (event.type === 'response.function_call_arguments.done' && event.call_id) {
              const toolName = event.name as AssistantToolName | undefined;
              const actionId = crypto.randomUUID();
              store.pushAction({ id: actionId, toolName: toolName ?? 'unknown', state: 'pending' });
              const result = toolName
                ? await executeAssistantTool(toolName, event.arguments ?? '', { navigate, currentPath: currentPathRef.current, language: i18n.language })
                : { output: { ok: false, error: 'unknown_tool' }, cardState: 'error' as const };
              store.resolveAction(actionId, result.cardState, result.detail);
              connectionRef.current?.send({ type: 'conversation.item.create', item: { type: 'function_call_output', call_id: event.call_id, output: JSON.stringify(result.output) } });
              connectionRef.current?.send({ type: 'response.create' });
            } else if (event.type === 'error') {
              releaseConnection();
              store.setMode('text', `${event.error?.message ?? t('error.generic')} ${t('notice.textFallback')}`);
            }
          },
        });
        if (cancelled || useAssistantStore.getState().mode !== 'voice') connection.close();
        else {
          connectionRef.current = connection;
          setMicStream(connection.micStream);
        }
      } catch (error) {
        fail(error);
      } finally {
        openingRef.current = false;
      }
    };
    void connect();
    return () => { cancelled = true; };
  }, [audioRef, i18n.language, mode, navigate, releaseConnection, status, t, user]);

  const sendText = async (text: string) => {
    const store = useAssistantStore.getState();
    if (store.mode === 'voice' && connectionRef.current) {
      store.upsertTranscript({ id: crypto.randomUUID(), role: 'user', text, final: true });
      connectionRef.current.send({ type: 'conversation.item.create', item: { type: 'message', role: 'user', content: [{ type: 'input_text', text }] } });
      connectionRef.current.send({ type: 'response.create' });
      return;
    }
    if (store.mode !== 'text') return;

    store.setTextBusy(true);
    store.setStatus('thinking');
    const history = store.transcript
      .filter((entry) => entry.final)
      .map((entry) => ({ role: entry.role, content: entry.text }));
    textHistoryRef.current = [...history, { role: 'user', content: text }];
    store.upsertTranscript({ id: crypto.randomUUID(), role: 'user', text, final: true });
    try {
      for (let iteration = 0; iteration < 5; iteration += 1) {
        const response = await aiApi.assistantChat({
          language: i18n.language,
          context: { currentPage: currentPathRef.current, userName: user?.user_metadata?.full_name ?? user?.email },
          messages: textHistoryRef.current.slice(-40),
        });
        if (!response.toolCalls?.length) {
          const message = response.message ?? '';
          textHistoryRef.current.push({ role: 'assistant', content: message });
          if (message) store.upsertTranscript({ id: crypto.randomUUID(), role: 'assistant', text: message, final: true });
          break;
        }
        textHistoryRef.current.push({ role: 'assistant', content: response.message ?? '', toolCalls: response.toolCalls });
        for (const call of response.toolCalls) {
          const toolName = call.name as AssistantToolName;
          const actionId = crypto.randomUUID();
          store.pushAction({ id: actionId, toolName, state: 'pending' });
          const result = await executeAssistantTool(toolName, call.arguments, { navigate, currentPath: currentPathRef.current, language: i18n.language });
          store.resolveAction(actionId, result.cardState, result.detail);
          textHistoryRef.current.push({ role: 'tool', toolCallId: call.id, content: JSON.stringify(result.output) });
        }
      }
    } catch (error) {
      store.upsertTranscript({ id: crypto.randomUUID(), role: 'assistant', text: error instanceof Error ? error.message : t('error.generic'), final: true });
    } finally {
      const current = useAssistantStore.getState();
      current.setTextBusy(false);
      if (current.mode === 'text' && current.status !== 'closed' && current.status !== 'docked') current.setStatus('idle');
    }
  };

  const switchMode = (nextMode: 'text' | 'voice') => {
    if (nextMode === 'text') releaseConnection();
    useAssistantStore.getState().setMode(nextMode);
  };

  const close = useCallback(() => {
    releaseConnection();
    assistantTextRef.current = {};
    textHistoryRef.current = [];
    const store = useAssistantStore.getState();
    store.clearSession();
    store.close();
  }, [releaseConnection]);

  useEffect(() => { if (!user && status !== 'closed') close(); }, [close, status, user]);
  useEffect(() => { if (location.pathname === '/train' && mode === 'voice') close(); }, [close, location.pathname, mode]);

  return { close, micStream, remoteStream, sendText, switchMode };
}
