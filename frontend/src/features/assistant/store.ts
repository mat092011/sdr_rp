import { create } from 'zustand';

export type AssistantMode = 'text' | 'voice';
export type AssistantStatus = 'closed' | 'idle' | 'connecting' | 'listening' | 'thinking' | 'speaking' | 'docked' | 'error';

export interface AssistantTranscriptEntry {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  final: boolean;
}

export interface ActionCardEntry {
  id: string;
  toolName: string;
  state: 'pending' | 'success' | 'error';
  detail?: string;
}

interface AssistantState {
  mode: AssistantMode;
  status: AssistantStatus;
  transcript: AssistantTranscriptEntry[];
  actions: ActionCardEntry[];
  pendingHandoff?: { callType: string; difficulty: number };
  errorMessage?: string;
  fallbackNotice?: string;
  textBusy: boolean;
  open: () => void;
  close: () => void;
  setStatus: (status: AssistantStatus) => void;
  setError: (message: string) => void;
  setMode: (mode: AssistantMode, notice?: string) => void;
  setTextBusy: (busy: boolean) => void;
  upsertTranscript: (entry: AssistantTranscriptEntry) => void;
  finalizeTranscript: (id: string, text?: string) => void;
  pushAction: (entry: ActionCardEntry) => void;
  resolveAction: (id: string, state: 'success' | 'error', detail?: string) => void;
  setPendingHandoff: (handoff?: { callType: string; difficulty: number }) => void;
  dock: () => void;
  undock: () => void;
  clearSession: () => void;
}

export const useAssistantStore = create<AssistantState>((set) => ({
  status: 'closed',
  mode: 'text',
  transcript: [],
  actions: [],
  pendingHandoff: undefined,
  errorMessage: undefined,
  fallbackNotice: undefined,
  textBusy: false,
  open: () => set({ mode: 'text', status: 'idle', transcript: [], actions: [], pendingHandoff: undefined, errorMessage: undefined, fallbackNotice: undefined, textBusy: false }),
  close: () => set({ mode: 'text', status: 'closed', transcript: [], actions: [], pendingHandoff: undefined, errorMessage: undefined, fallbackNotice: undefined, textBusy: false }),
  setStatus: (status) => set({ status }),
  setError: (message) => set({ status: 'error', errorMessage: message }),
  setMode: (mode, notice) => set({ mode, status: mode === 'voice' ? 'connecting' : 'idle', errorMessage: undefined, fallbackNotice: notice }),
  setTextBusy: (textBusy) => set({ textBusy }),
  upsertTranscript: (entry) => set((state) => {
    const index = state.transcript.findIndex((item) => item.id === entry.id);
    if (index < 0) return { transcript: [...state.transcript, entry] };
    const transcript = [...state.transcript];
    transcript[index] = { ...transcript[index], ...entry };
    return { transcript };
  }),
  finalizeTranscript: (id, text) => set((state) => ({
    transcript: state.transcript.map((entry) => entry.id === id
      ? { ...entry, text: text ?? entry.text, final: true }
      : entry),
  })),
  pushAction: (entry) => set((state) => ({ actions: [...state.actions, entry] })),
  resolveAction: (id, actionState, detail) => set((state) => ({
    actions: state.actions.map((action) => action.id === id ? { ...action, state: actionState, detail } : action),
  })),
  setPendingHandoff: (pendingHandoff) => set({ pendingHandoff }),
  dock: () => set((state) => ({ status: state.status === 'closed' ? 'closed' : 'docked' })),
  undock: () => set((state) => ({ status: state.status === 'docked' ? (state.mode === 'voice' ? 'listening' : 'idle') : state.status })),
  clearSession: () => set({ transcript: [], actions: [], pendingHandoff: undefined, errorMessage: undefined, fallbackNotice: undefined, textBusy: false }),
}));
