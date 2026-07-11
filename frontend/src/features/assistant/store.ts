import { create } from 'zustand';

export type AssistantStatus = 'closed' | 'connecting' | 'listening' | 'thinking' | 'speaking' | 'text-only' | 'docked' | 'error';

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
  setTextOnly: (notice: string) => void;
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
  transcript: [],
  actions: [],
  pendingHandoff: undefined,
  errorMessage: undefined,
  fallbackNotice: undefined,
  textBusy: false,
  open: () => set({ status: 'connecting', transcript: [], actions: [], pendingHandoff: undefined, errorMessage: undefined, fallbackNotice: undefined, textBusy: false }),
  close: () => set({ status: 'closed', transcript: [], actions: [], pendingHandoff: undefined, errorMessage: undefined, fallbackNotice: undefined, textBusy: false }),
  setStatus: (status) => set({ status }),
  setError: (message) => set({ status: 'error', errorMessage: message }),
  setTextOnly: (notice) => set({ status: 'text-only', errorMessage: undefined, fallbackNotice: notice }),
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
  undock: () => set((state) => ({ status: state.status === 'docked' ? 'listening' : state.status })),
  clearSession: () => set({ transcript: [], actions: [], pendingHandoff: undefined, errorMessage: undefined, fallbackNotice: undefined, textBusy: false }),
}));
