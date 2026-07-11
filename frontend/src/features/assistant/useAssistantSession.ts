import { useEffect, useRef, useState, type RefObject } from 'react';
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
  type?: string;
  event_id?: string;
  item_id?: string;
  response_id?: string;
  transcript?: string;
  delta?: string;
  call_id?: string;
  name?: string;
  arguments?: string;
  error?: { message?: string };
  response?: { id?: string };
};

export function useAssistantSession(audioRef: RefObject<HTMLAudioElement | null>) {
  const { t, i18n } = useTranslation('assistant');
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const status = useAssistantStore((state) => state.status);
  const connectionRef = useRef<RealtimeConnection | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const [micStream, setMicStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const assistantTextRef = useRef<Record<string, string>>({});
  const currentPathRef = useRef(location.pathname);
  const openingRef = useRef(false);
  const reconnectAttemptedRef = useRef(false);
  const reconnectingRef = useRef(false);
  const handoffResponseIdRef = useRef<string | null>(null);
  const awaitingHandoffResponseRef = useRef(false);
  const textHistoryRef = useRef<AssistantChatMessage[]>([]);
  currentPathRef.current = location.pathname;

  useEffect(() => {
    if (status === 'closed') {
      connectionRef.current?.close();
      connectionRef.current = null;
      remoteStreamRef.current = null;
      setMicStream(null);
      setRemoteStream(null);
    }
  }, [status]);

  useEffect(() => () => {
    connectionRef.current?.close();
    connectionRef.current = null;
    useAssistantStore.getState().close();
  }, []);

  useEffect(() => {
    if (status !== 'connecting' || openingRef.current) return;
    openingRef.current = true;
    let cancelled = false;
    const store = useAssistantStore.getState();

    const releaseConnection = () => {
      connectionRef.current?.close();
      connectionRef.current = null;
      remoteStreamRef.current = null;
      setMicStream(null);
      setRemoteStream(null);
    };

    const fail = (error: unknown, isReconnect: boolean) => {
      if (cancelled) return;
      releaseConnection();
      if (isReconnect) {
        store.setTextOnly(`${t('error.reconnect')} ${t('notice.textFallback')}`);
        return;
      }
      if (error instanceof GatewayError && error.statusCode === 409 && error.code === 'REALTIME_UNAVAILABLE') {
        store.setTextOnly(`${t('error.unavailable')} ${t('notice.textFallback')}`);
      } else if (error instanceof DOMException && error.name === 'NotAllowedError') {
        store.setTextOnly(`${t('error.micDenied')} ${t('notice.textFallback')}`);
      } else {
        store.setError(t('error.generic'));
      }
    };

    const connect = async (isReconnect = false) => {
      try {
        const session = await aiApi.createAssistantSession({
          language: i18n.language,
          context: { currentPage: window.location.pathname, userName: user?.user_metadata?.full_name ?? user?.email },
        });
        if (cancelled || useAssistantStore.getState().status === 'closed') return;
        const connection = await createRealtimeConnection({
          ...session,
          onConnectionStateChange: (state) => {
            if (state !== 'failed' && state !== 'disconnected') return;
            if (cancelled || openingRef.current || reconnectingRef.current || useAssistantStore.getState().status === 'closed') return;
            if (reconnectAttemptedRef.current) {
              releaseConnection();
              store.setTextOnly(`${t('error.reconnect')} ${t('notice.textFallback')}`);
              return;
            }
            reconnectAttemptedRef.current = true;
            reconnectingRef.current = true;
            openingRef.current = true;
            releaseConnection();
            void connect(true);
          },
          onRemoteStream: (stream) => {
            remoteStreamRef.current = stream;
            setRemoteStream(stream);
            if (!audioRef.current) return;
            audioRef.current.srcObject = stream;
            void audioRef.current.play().catch(() => {});
          },
          onEvent: async (event: RealtimeEvent) => {
            const activeStore = useAssistantStore.getState();
            const setInteractionStatus = (nextStatus: 'listening' | 'thinking' | 'speaking') => {
              if (useAssistantStore.getState().status !== 'docked') activeStore.setStatus(nextStatus);
            };
            if (event.type === 'connection.open') {
              connectionRef.current?.send({ type: 'response.create' });
            } else if (event.type === 'conversation.item.input_audio_transcription.completed' && event.transcript) {
              activeStore.upsertTranscript({ id: event.item_id ?? event.event_id ?? crypto.randomUUID(), role: 'user', text: event.transcript, final: true });
            } else if (event.type === 'response.output_audio_transcript.delta' && event.delta) {
              const id = event.item_id ?? event.response_id ?? 'assistant-stream';
              const text = (assistantTextRef.current[id] ?? '') + event.delta;
              assistantTextRef.current[id] = text;
              activeStore.upsertTranscript({ id, role: 'assistant', text, final: false });
              setInteractionStatus('speaking');
            } else if (event.type === 'response.output_audio_transcript.done') {
              const id = event.item_id ?? event.response_id ?? 'assistant-stream';
              activeStore.finalizeTranscript(id, event.transcript ?? assistantTextRef.current[id]);
              delete assistantTextRef.current[id];
              setInteractionStatus('listening');
            } else if (event.type === 'input_audio_buffer.speech_started') {
              setInteractionStatus('listening');
            } else if (event.type === 'input_audio_buffer.speech_stopped') {
              setInteractionStatus('thinking');
            } else if (event.type === 'response.function_call_arguments.done' && event.call_id) {
              const toolName = event.name as AssistantToolName | undefined;
              const actionId = crypto.randomUUID();
              activeStore.pushAction({ id: actionId, toolName: toolName ?? 'unknown', state: 'pending' });
              const result = toolName
                ? await executeAssistantTool(toolName, event.arguments ?? '', { navigate, currentPath: currentPathRef.current })
                : { output: { ok: false, error: 'unknown_tool' }, cardState: 'error' as const };
              activeStore.resolveAction(actionId, result.cardState, result.detail);
              connectionRef.current?.send({
                type: 'conversation.item.create',
                item: { type: 'function_call_output', call_id: event.call_id, output: JSON.stringify(result.output) },
              });
              connectionRef.current?.send({ type: 'response.create' });
              if (useAssistantStore.getState().pendingHandoff) awaitingHandoffResponseRef.current = true;
            } else if (event.type === 'response.created' && awaitingHandoffResponseRef.current) {
              handoffResponseIdRef.current = event.response?.id ?? event.response_id ?? null;
            } else if (event.type === 'response.done' && awaitingHandoffResponseRef.current
              && handoffResponseIdRef.current !== null
              && (handoffResponseIdRef.current === event.response?.id || handoffResponseIdRef.current === event.response_id)) {
              const handoff = useAssistantStore.getState().pendingHandoff;
              if (!handoff) return;
              awaitingHandoffResponseRef.current = false;
              handoffResponseIdRef.current = null;
              connectionRef.current?.close();
              connectionRef.current = null;
              remoteStreamRef.current = null;
              setMicStream(null);
              setRemoteStream(null);
              assistantTextRef.current = {};
              activeStore.clearSession();
              activeStore.close();
              navigate('/train', { state: handoff });
            } else if (event.type === 'error') {
              activeStore.setError(event.error?.message ?? t('error.generic'));
              connectionRef.current?.close();
              connectionRef.current = null;
              remoteStreamRef.current = null;
              setMicStream(null);
              setRemoteStream(null);
            }
          },
        });
        if (cancelled || useAssistantStore.getState().status === 'closed') connection.close();
        else {
          connectionRef.current = connection;
          setMicStream(connection.micStream);
        }
      } catch (error) {
        fail(error, isReconnect);
      } finally {
        openingRef.current = false;
        reconnectingRef.current = false;
      }
    };
    void connect();
    return () => { cancelled = true; };
  }, [audioRef, i18n.language, navigate, status, t, user]);

  const sendText = async (text: string) => {
    const activeStore = useAssistantStore.getState();
    const connection = connectionRef.current;
    if (connection && activeStore.status !== 'text-only') {
      activeStore.upsertTranscript({ id: crypto.randomUUID(), role: 'user', text, final: true });
      connection.send({
        type: 'conversation.item.create',
        item: { type: 'message', role: 'user', content: [{ type: 'input_text', text }] },
      });
      connection.send({ type: 'response.create' });
      return;
    }

    if (activeStore.status !== 'text-only') return;
    activeStore.setTextBusy(true);
    activeStore.setStatus('thinking');
    activeStore.upsertTranscript({ id: crypto.randomUUID(), role: 'user', text, final: true });
    textHistoryRef.current.push({ role: 'user', content: text });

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
          if (message) activeStore.upsertTranscript({ id: crypto.randomUUID(), role: 'assistant', text: message, final: true });
          break;
        }

        textHistoryRef.current.push({
          role: 'assistant',
          content: response.message ?? '',
          toolCalls: response.toolCalls,
        });
        for (const call of response.toolCalls) {
          const toolName = call.name as AssistantToolName;
          const actionId = crypto.randomUUID();
          activeStore.pushAction({ id: actionId, toolName, state: 'pending' });
          const result = await executeAssistantTool(toolName, call.arguments, { navigate, currentPath: currentPathRef.current });
          activeStore.resolveAction(actionId, result.cardState, result.detail);
          textHistoryRef.current.push({ role: 'tool', toolCallId: call.id, content: JSON.stringify(result.output) });
        }
      }
    } catch (error) {
      activeStore.upsertTranscript({
        id: crypto.randomUUID(),
        role: 'assistant',
        text: error instanceof Error ? error.message : t('error.generic'),
        final: true,
      });
    } finally {
      if (useAssistantStore.getState().status !== 'closed') {
        useAssistantStore.getState().setTextBusy(false);
        useAssistantStore.getState().setStatus('text-only');
      }
    }
  };

  const close = () => {
    connectionRef.current?.close();
    connectionRef.current = null;
    remoteStreamRef.current = null;
    setMicStream(null);
    setRemoteStream(null);
    assistantTextRef.current = {};
    textHistoryRef.current = [];
    awaitingHandoffResponseRef.current = false;
    handoffResponseIdRef.current = null;
    reconnectAttemptedRef.current = false;
    reconnectingRef.current = false;
    const store = useAssistantStore.getState();
    store.clearSession();
    store.close();
  };

  useEffect(() => {
    if (!user && status !== 'closed') close();
  }, [status, user]);

  useEffect(() => {
    if (location.pathname === '/train' && (connectionRef.current || status === 'connecting') && status !== 'text-only') {
      close();
    }
  }, [location.pathname, status]);

  return { close, micStream, remoteStream, sendText };
}
