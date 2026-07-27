import { supabase } from '../lib/supabase';
import { useUiStore } from '../store/ui.store';
import type {
  Tenant,
  User,
  EmailFramework,
  CallType,
  Difficulty,
  Personality,
  TtsVoice,
  ResearchResult,
  ResearchRun,
  ResearchRunGroup,
  SignalSource,
  CoachingReport,
  TranscriptTurn,
  UsageDaily,
  CallReport,
  Campaign,
  CampaignContext,
  CampaignStatus,
  CampaignOutcome,
  CampaignResearchEntry,
  CampaignEmail,
  CampaignQuestion,
  SequenceEmail,
  ApolloLeadCandidate,
  ApolloSearchResult,
  CampaignLead,
} from '../types';

const GATEWAY_URL = import.meta.env.VITE_GATEWAY_URL;
if (!GATEWAY_URL) throw new Error('VITE_GATEWAY_URL is required');

export class GatewayError extends Error {
  constructor(
    public statusCode: number,
    public code: string,
    message: string,
  ) {
    super(message);
    this.name = 'GatewayError';
  }
}

async function getToken(): Promise<string | null> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  return session?.access_token ?? null;
}

async function gatewayFetch<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const token = await getToken();

  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  if (options.body && !(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(`${GATEWAY_URL}${path}`, { ...options, headers });

  if (res.status === 401) {
    const body = (await res.json().catch(() => ({}))) as { error?: { code?: string; message?: string } };
    throw new GatewayError(401, body.error?.code ?? 'UNAUTHORIZED', body.error?.message ?? 'Unauthorized');
  }

  if (res.status === 403) {
    const body = (await res.json()) as { error?: { code?: string; message?: string } };
    if (
      body.error?.code === 'DEMO_LIMIT_EXCEEDED' ||
      body.error?.code === 'DEMO_EXPIRED'
    ) {
      useUiStore.getState().openUpgradeModal(body.error.message);
      throw new GatewayError(403, body.error.code, body.error.message ?? 'Limit exceeded');
    }
    if (body.error?.code === 'TENANT_INACTIVE') {
      useUiStore.getState().setTenantInactive(true);
    }
    if (body.error?.code === 'TENANT_UNASSIGNED') {
      useUiStore.getState().setTenantUnassigned(true);
    }
    throw new GatewayError(403, body.error?.code ?? 'FORBIDDEN', body.error?.message ?? 'Forbidden');
  }

  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as {
      error?: { code?: string; message?: string };
    };
    throw new GatewayError(
      res.status,
      body.error?.code ?? 'REQUEST_ERROR',
      body.error?.message ?? `Request failed with status ${res.status}`,
    );
  }

  if (res.status === 204) return undefined as T;
  const text = await res.text();
  return (text.trim() ? JSON.parse(text) : undefined) as T;
}

export type UserLanguage = 'en' | 'de' | 'ru' | 'uk';
type UserProfile = { id: string; email: string; role: string; tenantId: string; fullName: string | null; aboutMe: string | null; language: UserLanguage; createdAt: string | null };

// --- User self endpoint ---
export const userApi = {
  getMe: () => gatewayFetch<UserProfile>('/users/me'),

  updateMe: (data: { fullName?: string; aboutMe?: string | null; language?: UserLanguage }) =>
    gatewayFetch<UserProfile>('/users/me', {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  deleteMe: () =>
    gatewayFetch<void>('/users/me', { method: 'DELETE' }),

  // Super-admin only: persistently switch own active tenant. null resets to platform.
  switchTenant: (tenantId: string | null) =>
    gatewayFetch<{ tenantId: string }>('/users/me/tenant', {
      method: 'PATCH',
      body: JSON.stringify({ tenantId }),
    }),
};

// --- Tenant endpoints ---
export const tenantApi = {
  getMe: () => gatewayFetch<Tenant>('/tenants/me'),

  updateMe: (data: { about?: string | null }) =>
    gatewayFetch<{ success: boolean }>('/tenants/me', {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  list: () => gatewayFetch<Tenant[]>('/tenants'),

  create: (data: {
    name: string;
    slug: string;
    plan?: string;
    ownerEmail: string;
    ownerName: string;
    maxUsers?: number;
  }) =>
    gatewayFetch<Tenant>('/tenants', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  update: (
    id: string,
    data: Partial<{
      name: string;
      slug: string;
      plan: string;
      isActive: boolean;
      demoExpiresAt: string | null;
      maxUsers: number;
      settings: Record<string, unknown>;
      about: string | null;
    }>,
  ) =>
    gatewayFetch<Tenant>(`/tenants/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  setPlatformKeySharing: (tenantId: string, enabled: boolean) =>
    gatewayFetch<Tenant>(`/tenants/${tenantId}/platform-key`, {
      method: 'PATCH',
      body: JSON.stringify({ enabled }),
    }),

  delete: (id: string) => gatewayFetch<void>(`/tenants/${id}`, { method: 'DELETE' }),

  getUsers: (tenantId: string) => gatewayFetch<User[]>(`/tenants/${tenantId}/users`),

  inviteUser: (tenantId: string, data: { email: string; fullName: string; role?: string }) =>
    gatewayFetch<User>(`/tenants/${tenantId}/users`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateUser: (
    tenantId: string,
    userId: string,
    data: { isActive?: boolean; role?: string; fullName?: string; aboutMe?: string | null; confirmSuperadmin?: boolean },
  ) =>
    gatewayFetch<User>(`/tenants/${tenantId}/users/${userId}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  removeUser: (tenantId: string, userId: string) =>
    gatewayFetch<void>(`/tenants/${tenantId}/users/${userId}`, { method: 'DELETE' }),

  setAiKeys: (
    tenantId: string,
    keys: {
      providers?: Array<{
        provider: 'openai' | 'openai-compatible';
        apiKey?: string | null;
        baseUrl?: string | null;
      }>;
      apolloKey?: string | null;
    },
  ) =>
    gatewayFetch<{ success: boolean }>(`/tenants/${tenantId}/ai-keys`, {
      method: 'PUT',
      body: JSON.stringify(keys),
    }),

  getAiKeyStatus: (tenantId: string) =>
    gatewayFetch<{
      providers: Array<{
        provider: 'openai' | 'openai-compatible';
        baseUrl: string | null;
        keySet: boolean;
        source: 'tenant' | 'platform' | 'missing';
      }>;
      apollo: { keySet: boolean };
    }>(
      `/tenants/${tenantId}/ai-keys`,
    ),

  listAllUsers: () =>
    gatewayFetch<
      (User & {
        tenantId: string | null;
        tenantName: string | null;
        tenantSlug: string | null;
        tenantPlan: string | null;
        isOrphaned?: boolean;
        isUnassigned?: boolean;
      })[]
    >('/admin/users'),

  assignOrphanedUser: (userId: string, data: { tenantId: string; role: string; fullName?: string; confirmSuperadmin?: boolean }) =>
    gatewayFetch<User>(`/admin/users/${userId}/assign`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
};

export interface ChatRequestBody {
  callType: CallType;
  persona: {
    name: string;
    title: string;
    company: string;
    personality?: Personality;
  };
  language: string;
  difficulty?: number;
  currentWarmth?: number;
  history: { role: 'user' | 'assistant'; content: string }[];
  userMessage: string;
  turnIndex: number;
  campaignContext?: {
    productName?: string | null;
    productDescription?: string | null;
    painPoints?: string[];
    icp?: { industries?: string[]; companySizes?: string[]; titles?: string[]; geographies?: string[] };
    userNotes?: string | null;
  };
  campaignId?: string;
}

export interface RealtimeSessionRequest {
  callType: CallType;
  persona: ChatRequestBody['persona'];
  language: string;
  uiLanguage?: string;
  difficulty?: number;
  currentWarmth?: number;
  history?: ChatRequestBody['history'];
  campaignContext?: ChatRequestBody['campaignContext'];
  campaignId?: string;
}

// --- AI endpoints ---
export const aiApi = {
  generateEmails: (data: {
    prospectName: string;
    prospectTitle: string;
    prospectCompany: string;
    prospectEmail?: string;
    signal?: string;
    socialProof?: string;
    framework: EmailFramework;
    senderName?: string;
    senderTitle?: string;
    campaignId?: string;
    language?: string;
  }) =>
    gatewayFetch<{ content: string; framework: EmailFramework; model: string }>(
      '/ai/generate-emails',
      {
        method: 'POST',
        body: JSON.stringify(data),
      },
    ),

  sequences: (data: {
    prospectName: string;
    prospectTitle: string;
    prospectCompany: string;
    prospectEmail?: string;
    signal?: string;
    socialProof?: string;
    senderName?: string;
    senderTitle?: string;
    language?: string;
  }) =>
    gatewayFetch<{ sequence: SequenceEmail[]; model: string }>('/ai/sequences', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  research: (data: { company: string; prospectName?: string; prospectUrl?: string; campaignId?: string; language?: string; forceRefresh?: boolean }) =>
    gatewayFetch<{ data: ResearchResult; model: string | null; sources?: SignalSource[]; cached?: boolean; runId?: string }>('/ai/research', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  researchHistory: (params?: { page?: number; limit?: number }) => {
    const q = new URLSearchParams();
    if (params?.page) q.set('page', String(params.page));
    if (params?.limit) q.set('limit', String(params.limit));
    const qs = q.toString();
    return gatewayFetch<{ data: ResearchRun[]; total: number; page: number; limit: number }>(
      `/ai/research/history${qs ? `?${qs}` : ''}`,
    );
  },

  researchHistoryGrouped: (params?: { page?: number; limit?: number }) => {
    const q = new URLSearchParams();
    if (params?.page) q.set('page', String(params.page));
    if (params?.limit) q.set('limit', String(params.limit));
    const qs = q.toString();
    return gatewayFetch<{ data: ResearchRunGroup[]; total: number; page: number; limit: number }>(
      `/ai/research/history/grouped${qs ? `?${qs}` : ''}`,
    );
  },

  researchRun: (id: string) => gatewayFetch<ResearchRun>(`/ai/research/${id}`),

  deleteResearch: (id: string) =>
    gatewayFetch<void>(`/ai/research/${id}`, { method: 'DELETE' }),

  chat: (data: ChatRequestBody) =>
    gatewayFetch<{ prospectResponse: string; warmthDelta: number; model: string }>('/ai/chat', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  createRealtimeSession: (data: RealtimeSessionRequest) =>
    gatewayFetch<{
      clientSecret: string;
      model: string;
      expiresAt: string;
      coachHints: { enabled: boolean; instructions?: string; minIntervalMs?: number };
    }>('/ai/realtime-session', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  createAssistantSession: (body: {
    language?: string;
    context?: { currentPage?: string; userName?: string };
  }) =>
    gatewayFetch<{ clientSecret: string; model: string; expiresAt: string }>('/ai/assistant-session', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  assistantChat: (body: {
    language?: string;
    context?: { currentPage?: string; userName?: string };
    messages: Array<{
      role: 'user' | 'assistant' | 'tool';
      content: string;
      toolCallId?: string;
      toolCalls?: Array<{ id: string; name: string; arguments: string }>;
    }>;
  }) =>
    gatewayFetch<{
      message: string | null;
      toolCalls: Array<{ id: string; name: string; arguments: string }> | null;
      model: string;
    }>('/ai/assistant-chat', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  assistantWebSearch: (body: { query: string; focus?: string; language?: string }) =>
    gatewayFetch<{ result: string; model: string }>('/ai/assistant-web-search', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  coach: (data: {
    callType: string;
    transcript: TranscriptTurn[];
    finalWarmth: number;
    durationSeconds: number;
    language?: string;
    campaignId?: string;
    // The coach_system rubric interpolates these; older callers may omit them.
    persona?: { name: string; title: string; company: string };
    difficulty?: number;
    campaignContext?: ChatRequestBody['campaignContext'];
  }) =>
    gatewayFetch<{ report: CoachingReport; model: string; reportId: string | null }>('/ai/coach', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  transcribe: async (audioBlob: Blob, language?: string): Promise<{ text: string }> => {
    const token = await getToken();
    const formData = new FormData();
    // Append language BEFORE the file so the gateway has it in data.fields while streaming
    // the file part. Biases Whisper to the call language → no cross-language hallucinations.
    if (language) formData.append('language', language);
    formData.append('file', audioBlob, 'audio.webm');

    const res = await fetch(`${GATEWAY_URL}/ai/transcribe`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: formData,
    });

    if (!res.ok) throw new GatewayError(res.status, 'TRANSCRIBE_ERROR', 'Transcription failed');
    return res.json() as Promise<{ text: string }>;
  },

  tts: async (
    text: string,
    voice: TtsVoice = 'nova',
    signal?: AbortSignal,
    personality?: Personality,
    difficulty?: Difficulty,
  ): Promise<Blob> => {
    const token = await getToken();
    const res = await fetch(`${GATEWAY_URL}/ai/tts`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ text, voice, personality, difficulty }),
      signal,
    });

    if (!res.ok) throw new GatewayError(res.status, 'TTS_ERROR', 'Text-to-speech failed');
    return res.blob();
  },

  ttsFetch: async (
    text: string,
    voice: TtsVoice = 'nova',
    signal?: AbortSignal,
    personality?: Personality,
    difficulty?: Difficulty,
  ): Promise<Response> => {
    const token = await getToken();
    const res = await fetch(`${GATEWAY_URL}/ai/tts`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ text, voice, personality, difficulty }),
      signal,
    });
    if (!res.ok) throw new GatewayError(res.status, 'TTS_ERROR', 'Text-to-speech failed');
    return res;
  },

  chatStream: async function* (
    data: ChatRequestBody,
    signal?: AbortSignal,
  ): AsyncGenerator<ChatStreamEvent> {
    const token = await getToken();
    const res = await fetch(`${GATEWAY_URL}/ai/chat/stream`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(data),
      signal,
    });

    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: { code?: string; message?: string } };
      throw new GatewayError(
        res.status,
        body.error?.code ?? 'CHAT_STREAM_ERROR',
        body.error?.message ?? 'Chat stream failed',
      );
    }

    const reader = res.body!.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const parts = buffer.split('\n\n');
        buffer = parts.pop() ?? '';

        for (const part of parts) {
          const lines = part.trim().split('\n');
          let eventType = '';
          let dataStr = '';
          for (const line of lines) {
            if (line.startsWith('event: ')) eventType = line.slice(7).trim();
            else if (line.startsWith('data: ')) dataStr = line.slice(6).trim();
          }
          if (!dataStr) continue;
          try {
            const payload = JSON.parse(dataStr) as Record<string, unknown>;
            if (eventType === 'token') yield { type: 'token', text: payload.text as string };
            else if (eventType === 'done')
              yield {
                type: 'done',
                warmthDelta: payload.warmthDelta as number,
                prospectResponse: payload.prospectResponse as string,
                model: payload.model as string,
              };
            else if (eventType === 'error') yield { type: 'error', message: payload.message as string };
          } catch {
            // malformed JSON chunk — skip
          }
        }
      }
    } finally {
      reader.releaseLock();
    }
  },
};

// --- Apollo endpoints ---
export interface ApolloSearchFilters {
  titles?: string[];
  industries?: string[];
  companySizes?: string[];
  locations?: string[];
  domains?: string[];
  page?: number;
  perPage?: number;
}

export const apolloApi = {
  search: (filters: ApolloSearchFilters) =>
    gatewayFetch<ApolloSearchResult>('/apollo/search', {
      method: 'POST',
      body: JSON.stringify(filters),
    }),

  importLeads: (campaignId: string, leads: ApolloLeadCandidate[]) =>
    gatewayFetch<{ data: CampaignLead[]; importedCount: number }>(
      `/campaigns/${campaignId}/leads/import`,
      { method: 'POST', body: JSON.stringify({ leads }) },
    ),

  listLeads: (campaignId: string) =>
    gatewayFetch<{ data: CampaignLead[] }>(`/campaigns/${campaignId}/leads`),

  linkResearchRun: (campaignId: string, leadId: string, researchRunId: string) =>
    gatewayFetch<{ success: boolean }>(`/campaigns/${campaignId}/leads/${leadId}`, {
      method: 'PATCH',
      body: JSON.stringify({ researchRunId }),
    }),
};

// --- Usage endpoints ---
export const usageApi = {
  getSummary: () =>
    gatewayFetch<{ today: UsageDaily | null; last30Days: UsageDaily[]; demoLimits: unknown }>(
      '/usage/summary',
    ),

  getEvents: (params?: { page?: number; limit?: number; feature?: string }) => {
    const q = new URLSearchParams();
    if (params?.page) q.set('page', String(params.page));
    if (params?.limit) q.set('limit', String(params.limit));
    if (params?.feature) q.set('feature', params.feature);
    return gatewayFetch<{ data: unknown[]; total: number; page: number; limit: number }>(
      `/usage/events?${q}`,
    );
  },

  getStats: () =>
    gatewayFetch<{ totalCalls: number; successfulCalls: number; totalEmails: number }>('/usage/stats'),

  getAdminUsage: () => gatewayFetch<unknown[]>('/admin/usage'),

  getTenantUsage: (tenantId: string) =>
    gatewayFetch<UsageDaily[]>(`/admin/tenants/${tenantId}/usage`),

  getLatency: (days = 7) =>
    gatewayFetch<{ days: number; rows: LatencyRow[] }>(`/admin/latency?days=${days}`),
};

// One percentile row from latency_stats(): a metric for an event_type × provider.
export interface LatencyRow {
  event_type: string;
  ai_provider: string;
  metric: string;
  p50: number | null;
  p95: number | null;
  n: number;
}

// --- Reports endpoints ---
export const reportsApi = {
  getAll: (params?: { page?: number; limit?: number }) => {
    const q = new URLSearchParams();
    if (params?.page) q.set('page', String(params.page));
    if (params?.limit) q.set('limit', String(params.limit));
    return gatewayFetch<{ data: CallReport[]; total: number; page: number; limit: number }>(
      `/reports?${q}`,
    );
  },

  getOne: (id: string) => gatewayFetch<CallReport>(`/reports/${id}`),
};

// --- Train in-progress call session (draft) endpoints ---
// A draft is upserted after every phrase so an interrupted call can be resumed.
export interface CallSessionSnapshot {
  callType: CallType;
  persona: { name: string; title: string; company: string; personality?: Personality };
  language: string;
  difficulty: Difficulty;
  transcript: TranscriptTurn[];
  warmthScore: number;
  turnIndex: number;
  campaignId?: string;
}

export interface ActiveCallSession extends CallSessionSnapshot {
  id: string;
  startedAt: string;
  updatedAt: string;
}

export const trainSessionApi = {
  saveSession: (data: CallSessionSnapshot) =>
    gatewayFetch<{ id: string }>('/ai/call-session', {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  getActiveSession: () =>
    gatewayFetch<{ session: ActiveCallSession | null }>('/ai/call-session/active'),

  completeSession: (usage?: {
    tokensIn?: number;
    tokensOut?: number;
    model?: string;
    durationMs?: number;
    mode?: 'realtime' | 'http';
    fallbackReason?: string;
    hintCount?: number;
    bargeInCount?: number;
  }) =>
    gatewayFetch<{ success: boolean }>('/ai/call-session/complete', {
      method: 'POST',
      body: JSON.stringify(usage ? { usage } : {}),
    }),
};

// --- Train prompt endpoints ---
export const trainPromptsApi = {
  getOverrides: (tenantId: string) =>
    gatewayFetch<{ promptKey: string; promptText: string; updatedAt: string }[]>(
      `/tenants/${tenantId}/train-prompts`,
    ),

  setOverride: (tenantId: string, key: string, promptText: string) =>
    gatewayFetch<{ success: boolean }>(`/tenants/${tenantId}/train-prompts/${key}`, {
      method: 'PUT',
      body: JSON.stringify({ promptText }),
    }),

  deleteOverride: (tenantId: string, key: string) =>
    gatewayFetch<void>(`/tenants/${tenantId}/train-prompts/${key}`, { method: 'DELETE' }),

  getGlobalDefaults: () =>
    gatewayFetch<{ promptKey: string; promptText: string; updatedAt: string }[]>(
      '/admin/train-prompts',
    ),

  setGlobalDefault: (key: string, promptText: string) =>
    gatewayFetch<{ success: boolean }>(`/admin/train-prompts/${key}`, {
      method: 'PUT',
      body: JSON.stringify({ promptText }),
    }),

  getTenantDefaults: (tenantId: string) =>
    gatewayFetch<{ promptKey: string; promptText: string; updatedAt: string }[]>(
      `/tenants/${tenantId}/train-prompt-defaults`,
    ),

  setTenantDefault: (tenantId: string, key: string, promptText: string) =>
    gatewayFetch<{ success: boolean }>(`/tenants/${tenantId}/train-prompt-defaults/${key}`, {
      method: 'PUT',
      body: JSON.stringify({ promptText }),
    }),

  deleteTenantDefault: (tenantId: string, key: string) =>
    gatewayFetch<void>(`/tenants/${tenantId}/train-prompt-defaults/${key}`, { method: 'DELETE' }),
};

// --- AI prompt endpoints (global, super-admin managed) ---
export type AiPromptRow = {
  promptKey: string;
  promptText: string;
  category: string;
  description: string | null;
  updatedAt: string;
};

export const aiPromptsApi = {
  list: () => gatewayFetch<AiPromptRow[]>('/admin/ai-prompts'),

  update: (key: string, promptText: string) =>
    gatewayFetch<{ success: boolean }>(`/admin/ai-prompts/${key}`, {
      method: 'PUT',
      body: JSON.stringify({ promptText }),
    }),
};

// --- Campaign endpoints ---
export const campaignApi = {
  list: () => gatewayFetch<Campaign[]>('/campaigns'),

  get: (id: string) => gatewayFetch<Campaign>(`/campaigns/${id}`),

  create: (data: { name: string; goal: string }) =>
    gatewayFetch<Campaign>('/campaigns', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  update: (
    id: string,
    data: Partial<{
      name: string;
      status: CampaignStatus;
      goal: string;
      context: Partial<CampaignContext>;
      confirmedAt: string;
      outcome: CampaignOutcome;
      closeComment: string;
      closedAt: string;
    }>,
  ) =>
    gatewayFetch<Campaign>(`/campaigns/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  delete: (id: string) =>
    gatewayFetch<void>(`/campaigns/${id}`, { method: 'DELETE' }),

  chat: (data: { campaignId: string; message: string }) =>
    gatewayFetch<{ reply: string; isComplete: boolean; context: CampaignContext; campaignName?: string; question?: CampaignQuestion }>(
      '/ai/campaign-chat',
      { method: 'POST', body: JSON.stringify(data) },
    ),

  complete: (id: string, data: { outcome: CampaignOutcome; comment: string }) =>
    gatewayFetch<Campaign>(`/campaigns/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        status: 'completed',
        outcome: data.outcome,
        closeComment: data.comment,
        closedAt: new Date().toISOString(),
      }),
    }),

  reopen: (id: string) =>
    gatewayFetch<Campaign>(`/campaigns/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'active' }),
    }),

  getResearch: (id: string) =>
    gatewayFetch<CampaignResearchEntry[]>(`/campaigns/${id}/research`),

  getEmails: (id: string) =>
    gatewayFetch<CampaignEmail[]>(`/campaigns/${id}/emails`),

  getReports: (id: string, params?: { page?: number; limit?: number }) => {
    const q = new URLSearchParams();
    if (params?.page) q.set('page', String(params.page));
    if (params?.limit) q.set('limit', String(params.limit));
    const qs = q.toString();
    return gatewayFetch<{ data: CallReport[]; total: number; page: number; limit: number }>(
      `/campaigns/${id}/reports${qs ? `?${qs}` : ''}`,
    );
  },

  deleteResearch: (campaignId: string, entryId: string) =>
    gatewayFetch<void>(`/campaigns/${campaignId}/research/${entryId}`, { method: 'DELETE' }),
};

// --- Agent Creator endpoints (an Agent extends a Campaign) ---

export interface AgentBoundaryRule {
  topic: string;
  detail?: string;
}
export interface GraduationCriteria {
  minSendCount?: number;
  minPositiveReplyRate?: number;
  minDaysActive?: number;
}
export interface AgentConfig {
  canDo: AgentBoundaryRule[];
  cannotDo: AgentBoundaryRule[];
  sendAutonomy: 'approval_required' | 'auto';
  graduationCriteria: GraduationCriteria;
  segmentType: string | null;
  segmentSize: number | null;
}
export type AgentStepType = 'research' | 'email' | 'call' | 'wait' | 'branch';
export interface AgentStep {
  id: string;
  agentId: string;
  stepOrder: number;
  stepType: AgentStepType;
  config: Record<string, unknown>;
}
export interface AgentStepInput {
  stepOrder: number;
  stepType: AgentStepType;
  config?: Record<string, unknown>;
}
export interface GraduationCheck {
  criterion: string;
  required: number;
  actual: number;
  met: boolean;
}
export interface GraduationStatus {
  stats: { sendCount: number; positiveReplyRate: number; daysActive: number };
  eligible: boolean;
  checks: GraduationCheck[];
}
export interface AgentActivity {
  id: string;
  agentId: string | null;
  leadKey: string | null;
  actor: 'system' | 'user';
  activityType: string;
  payload: Record<string, unknown>;
  createdAt: string;
}
export interface AgentApproval {
  id: string;
  agentId: string;
  leadKey: string | null;
  stepOrder: number | null;
  emailNumber: number | null;
  subject: string | null;
  body: string;
  status: string;
  reviewReason: string | null;
  matchedTopics: string[];
  createdAt: string;
}

export const agentApi = {
  getConfig: (id: string) => gatewayFetch<AgentConfig>(`/agents/${id}/config`),

  updateConfig: (id: string, patch: Partial<AgentConfig>) =>
    gatewayFetch<AgentConfig>(`/agents/${id}/config`, { method: 'PATCH', body: JSON.stringify(patch) }),

  getSteps: (id: string) => gatewayFetch<AgentStep[]>(`/agents/${id}/steps`),

  putSteps: (id: string, steps: AgentStepInput[]) =>
    gatewayFetch<AgentStep[]>(`/agents/${id}/steps`, { method: 'PUT', body: JSON.stringify({ steps }) }),

  startLead: (id: string, leadId: string) =>
    gatewayFetch<{ id: string; status: string }>(`/agents/${id}/leads/${leadId}/start`, { method: 'POST' }),

  setAutonomy: (id: string, mode: 'auto' | 'approval_required') =>
    gatewayFetch<{ sendAutonomy: string; evaluation?: GraduationStatus }>(`/agents/${id}/autonomy`, {
      method: 'POST',
      body: JSON.stringify({ mode }),
    }),

  graduation: (id: string) => gatewayFetch<GraduationStatus>(`/agents/${id}/graduation`),

  activity: (id: string, limit = 100) =>
    gatewayFetch<AgentActivity[]>(`/agents/${id}/activity?limit=${limit}`),

  approvals: (id: string) => gatewayFetch<AgentApproval[]>(`/agents/${id}/approvals`),

  approve: (id: string, messageId: string) =>
    gatewayFetch<{ status: string }>(`/agents/${id}/approvals/${messageId}/approve`, { method: 'POST' }),

  reject: (id: string, messageId: string) =>
    gatewayFetch<{ status: string }>(`/agents/${id}/approvals/${messageId}/reject`, { method: 'POST' }),

  run: (id: string) => gatewayFetch<{ executed: number }>(`/agents/${id}/run`, { method: 'POST' }),
};

// --- Sending mailbox (per-user SMTP/IMAP) ---

export interface MailboxStatus {
  connected: boolean;
  fromEmail?: string;
  fromName?: string | null;
  smtpHost?: string;
  imapHost?: string;
  isActive?: boolean;
}
export interface MailboxInput {
  fromEmail: string;
  fromName?: string;
  smtpHost: string;
  smtpPort?: number;
  smtpSecure?: boolean;
  imapHost: string;
  imapPort?: number;
  authUser?: string;
  password: string;
}

// --- Teleprompter (Phase 2 live-call co-pilot) ---

export type CueKind = 'objection' | 'answer' | 'question' | 'proof' | 'warning';
export interface Cue { kind: CueKind; text: string; at?: string }
export type TranscriptSpeaker = 'rep' | 'prospect';
export interface TranscriptSegment { speaker: TranscriptSpeaker; text: string; at: string }
export interface TeleprompterSession {
  id: string;
  source: 'browser' | 'dialer';
  status: 'active' | 'ended';
  transcript: TranscriptSegment[];
  cues: Cue[];
  startedAt: string;
  endedAt: string | null;
}
export interface TransportInfo { source: 'browser' | 'dialer'; available: boolean; detail: string }

export const teleprompterApi = {
  transports: () => gatewayFetch<{ transports: TransportInfo[] }>('/ai/teleprompter/transports'),

  start: (body: { agentId?: string; leadId?: string; researchRunId?: string; source?: 'browser' | 'dialer' }) =>
    gatewayFetch<TeleprompterSession>('/ai/teleprompter/sessions', { method: 'POST', body: JSON.stringify(body) }),

  segment: (id: string, speaker: TranscriptSpeaker, text: string) =>
    gatewayFetch<{ cues: Cue[]; session: TeleprompterSession }>(`/ai/teleprompter/sessions/${id}/segment`, {
      method: 'POST',
      body: JSON.stringify({ speaker, text }),
    }),

  // Multipart audio chunk → transcribe + ingest. Raw fetch (FormData), like transcribe.
  audio: async (id: string, blob: Blob, speaker: TranscriptSpeaker, language?: string) => {
    const token = await getToken();
    const fd = new FormData();
    fd.append('speaker', speaker);
    if (language) fd.append('language', language);
    fd.append('file', blob, 'chunk.webm');
    const res = await fetch(`${GATEWAY_URL}/ai/teleprompter/sessions/${id}/audio`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: fd,
    });
    if (!res.ok) throw new GatewayError(res.status, 'TELEPROMPTER_AUDIO_ERROR', 'Audio ingest failed');
    return res.json() as Promise<{ text: string; cues: Cue[]; session: TeleprompterSession }>;
  },

  end: (id: string) => gatewayFetch<{ ok: boolean }>(`/ai/teleprompter/sessions/${id}/end`, { method: 'POST' }),
  get: (id: string) => gatewayFetch<TeleprompterSession>(`/ai/teleprompter/sessions/${id}`),
};

export const mailboxApi = {
  status: () => gatewayFetch<MailboxStatus>('/mailbox'),
  test: (input: MailboxInput) =>
    gatewayFetch<{ smtp: boolean; imap: boolean; error?: string }>('/mailbox/test', { method: 'POST', body: JSON.stringify(input) }),
  save: (input: MailboxInput) =>
    gatewayFetch<MailboxStatus>('/mailbox', { method: 'POST', body: JSON.stringify(input) }),
};

// --- Problem report endpoints ---
export type ProblemCategory = 'technical' | 'ai_behavior' | 'visual' | 'language';

export interface ProblemReport {
  id: string;
  tenantId: string;
  userId: string;
  category: ProblemCategory;
  description: string;
  screenshotPath: string | null;
  pageUrl: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
  userEmail: string | null;
  userName: string | null;
  tenantName: string | null;
  screenshotUrl: string | null;
}

export const problemReportsApi = {
  // Submit a report. `form` is a FormData with category/description/pageUrl/metadata
  // text fields and an optional `screenshot` image file (multipart, like transcribe).
  create: async (form: FormData): Promise<{ id: string }> => {
    const token = await getToken();
    const res = await fetch(`${GATEWAY_URL}/problem-reports`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      body: form,
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: { code?: string; message?: string } };
      throw new GatewayError(
        res.status,
        body.error?.code ?? 'PROBLEM_REPORT_ERROR',
        body.error?.message ?? 'Failed to submit report',
      );
    }
    return res.json() as Promise<{ id: string }>;
  },

  list: (params?: { page?: number; limit?: number }) => {
    const q = new URLSearchParams();
    if (params?.page) q.set('page', String(params.page));
    if (params?.limit) q.set('limit', String(params.limit));
    const qs = q.toString();
    return gatewayFetch<{ data: ProblemReport[]; total: number; page: number; limit: number }>(
      `/problem-reports${qs ? `?${qs}` : ''}`,
    );
  },

  remove: (id: string) => gatewayFetch<void>(`/problem-reports/${id}`, { method: 'DELETE' }),
};

export type ChatStreamEvent =
  | { type: 'token'; text: string }
  | { type: 'done'; warmthDelta: number; prospectResponse: string; model: string }
  | { type: 'error'; message: string };

