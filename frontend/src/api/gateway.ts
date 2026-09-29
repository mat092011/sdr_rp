import { useUiStore } from '../store/ui.store';
import type {
  Tenant,
  User,
  EmailFramework,
  CallType,
  Difficulty,
  Personality,
  Gender,
  TtsVoice,
  ProspectProfile,
  ResearchResult,
  ResearchRun,
  ResearchRunGroup,
  SignalSource,
  CoachingReport,
  TranscriptTurn,
  UsageDaily,
  ActivityDay,
  CallReport,
  Campaign,
  CampaignContext,
  CampaignStatus,
  CampaignOutcome,
  CampaignResearchEntry,
  CampaignEmail,
  CampaignQuestion,
  SequenceEmail,
  AccountNote,
  AdmissionDecision,
  BuyerSegment,
  EvidenceGuidance,
  EvidenceNotice,
  PreflightResult,
  CampaignReadiness,
  Capability,
  ProofUnit,
  RegistryStatus,
  ApolloLeadCandidate,
  ApolloSearchResult,
  CampaignLead,
  GeneratedEmailContent,
  GeneratedEmailRecord,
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

async function gatewayFetch<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string>),
  };

  if (options.body && !(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }

  // The session is an httpOnly cookie on the shared parent domain — no bearer token.
  const res = await fetch(`${GATEWAY_URL}${path}`, {
    ...options,
    headers,
    credentials: 'include',
  });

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
    // The self-serve demo's lifetime cap. A different modal from the one above: that
    // one serves paying pilot tenants and offers "maybe later", and there is no later
    // here — the allowance never resets.
    if (body.error?.code === 'DEMO_QUOTA_EXHAUSTED') {
      const err = body.error as DemoQuotaError;
      useUiStore.getState().openDemoQuotaModal({
        // Defaulted rather than asserted: the modal's copy is generic enough to
        // read correctly for any feature, and a malformed error must still raise
        // the wall rather than fall through to a silent 403.
        feature: err.feature ?? 'calls',
        used: err.used ?? 0,
        limit: err.limit ?? 0,
      });
      throw new GatewayError(403, body.error.code, body.error.message ?? 'Demo quota exhausted');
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
type UserProfile = { id: string; email: string; role: string; tenantId: string; fullName: string | null; aboutMe: string | null; companyName: string | null; language: UserLanguage; createdAt: string | null };

// --- User self endpoint ---
export const userApi = {
  getMe: () => gatewayFetch<UserProfile>('/users/me'),

  updateMe: (data: { fullName?: string; aboutMe?: string | null; companyName?: string | null; language?: UserLanguage }) =>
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

// --- Capability registry / proof library ---
export const accountNoteApi = {
  list: (company?: string) =>
    gatewayFetch<AccountNote[]>(`/account-notes${company ? `?company=${encodeURIComponent(company)}` : ''}`),

  create: (data: { company: string; kind: AccountNote['kind']; note: string }) =>
    gatewayFetch<AccountNote>('/account-notes', { method: 'POST', body: JSON.stringify(data) }),

  remove: (id: string) => gatewayFetch<void>(`/account-notes/${id}`, { method: 'DELETE' }),
};

export const buyerSegmentApi = {
  list: () => gatewayFetch<BuyerSegment[]>('/buyer-segments'),

  create: (data: Partial<BuyerSegment>) =>
    gatewayFetch<BuyerSegment>('/buyer-segments', { method: 'POST', body: JSON.stringify(data) }),

  update: (id: string, data: Partial<BuyerSegment>) =>
    gatewayFetch<BuyerSegment>(`/buyer-segments/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),

  // Separate from update() for the same reason capabilities are: editing revokes
  // review, so approving is its own deliberate action.
  setStatus: (id: string, status: RegistryStatus) =>
    gatewayFetch<BuyerSegment>(`/buyer-segments/${id}/status`, {
      method: 'POST',
      body: JSON.stringify({ status }),
    }),

  remove: (id: string) => gatewayFetch<void>(`/buyer-segments/${id}`, { method: 'DELETE' }),
};

export const capabilityApi = {
  list: () => gatewayFetch<Capability[]>('/capabilities'),

  create: (data: Partial<Capability>) =>
    gatewayFetch<Capability>('/capabilities', { method: 'POST', body: JSON.stringify(data) }),

  update: (id: string, data: Partial<Capability>) =>
    gatewayFetch<Capability>(`/capabilities/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),

  // Separate from update(): editing content revokes review, so approving is its
  // own action rather than a side effect of saving.
  setStatus: (id: string, status: RegistryStatus) =>
    gatewayFetch<Capability>(`/capabilities/${id}/status`, {
      method: 'POST',
      body: JSON.stringify({ status }),
    }),

  remove: (id: string) => gatewayFetch<void>(`/capabilities/${id}`, { method: 'DELETE' }),

  listProof: () => gatewayFetch<ProofUnit[]>('/proof-units'),

  createProof: (data: Partial<ProofUnit>) =>
    gatewayFetch<ProofUnit>('/proof-units', { method: 'POST', body: JSON.stringify(data) }),

  updateProof: (id: string, data: Partial<ProofUnit>) =>
    gatewayFetch<ProofUnit>(`/proof-units/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),

  setProofStatus: (id: string, status: RegistryStatus) =>
    gatewayFetch<ProofUnit>(`/proof-units/${id}/status`, {
      method: 'POST',
      body: JSON.stringify({ status }),
    }),

  removeProof: (id: string) => gatewayFetch<void>(`/proof-units/${id}`, { method: 'DELETE' }),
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
        provider: 'openai' | 'openai-compatible' | 'openai-compatible-train' | 'cartesia' | 'deepgram';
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
        provider: 'openai' | 'openai-compatible' | 'openai-compatible-train' | 'cartesia' | 'deepgram';
        baseUrl: string | null;
        keySet: boolean;
        // 'inherited' is the Train slot only: no key of its own, so it uses the shared text credential.
        source: 'tenant' | 'platform' | 'missing' | 'inherited';
      }>;
      apollo: { keySet: boolean };
      // Consecutive TTS turns served by the fallback engine. Non-zero means the primary engine is
      // failing while calls still produce audio — the fault that E8 made inaudible.
      ttsFallbackRun: number;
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
  // E15 — the reserved call, so the turn's usage row carries the call's A/B arms. Never an arm itself.
  callSessionId?: string;
}

// TTS params. The concrete voice is resolved server-side from { gender, language } (Cartesia UUID or
// OpenAI marin/cedar); `voice` is only an optional OpenAI override, unused by the Train path.
export interface TtsParams {
  language: string;
  gender?: Gender;
  personality?: Personality;
  difficulty?: Difficulty;
  voice?: TtsVoice;
  // The call this utterance belongs to (Phase E). The gateway resolves the pinned engine from it; the
  // client never names an engine. Omitted outside a live call → the globally configured engine.
  callSessionId?: string;
}

function ttsBody(text: string, params: TtsParams) {
  return {
    text,
    language: params.language,
    ...(params.gender ? { gender: params.gender } : {}),
    ...(params.personality ? { personality: params.personality } : {}),
    ...(params.difficulty ? { difficulty: params.difficulty } : {}),
    ...(params.voice ? { voice: params.voice } : {}),
    ...(params.callSessionId ? { callSessionId: params.callSessionId } : {}),
  };
}

// --- AI endpoints ---
export const aiApi = {
  generateEmails: (data: {
    prospectName: string;
    prospectTitle: string;
    prospectCompany: string;
    signal?: string;
    researchRunId?: string;
    signalId?: string;
    socialProof?: string;
    framework: EmailFramework;
    senderName?: string;
    senderTitle?: string;
    campaignId?: string;
    language?: string;
    prospectEmail?: string;
    /** The draft this request replaces; links the two in history. */
    regeneratedFromId?: string;
  }) =>
    // content is null when admission suppressed the request (HTTP 200).
    gatewayFetch<{
      content: string | null;
      /** Additional variants when the evidence justified offering a choice. */
      alternatives?: string[];
      framework: EmailFramework;
      model: string | null;
      admission?: AdmissionDecision;
      briefId?: string | null;
      /** The history row; null when the history write failed. */
      generationId?: string | null;
      notices?: EvidenceNotice[];
      guidance?: EvidenceGuidance[];
      capabilityName?: string | null;
    }>(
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
    signal?: string;
    socialProof?: string;
    researchRunId?: string;
    signalId?: string;
    senderName?: string;
    senderTitle?: string;
    campaignId?: string;
    language?: string;
    prospectEmail?: string;
    /** The draft this request replaces; links the two in history. */
    regeneratedFromId?: string;
  }) =>
    // sequence is null when admission suppressed the request (HTTP 200).
    gatewayFetch<{
      sequence: SequenceEmail[] | null;
      model: string | null;
      admission?: AdmissionDecision;
      briefId?: string | null;
      /** The history row; null when the history write failed. */
      generationId?: string | null;
      notices?: EvidenceNotice[];
      guidance?: EvidenceGuidance[];
      capabilityName?: string | null;
    }>('/ai/sequences', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  /**
   * What the evidence supports, without generating. No AI call and no demo-limit
   * spend, so it is safe to call while the form is being filled in.
   */
  generatePreflight: (data: {
    prospectTitle: string;
    prospectName?: string;
    prospectCompany?: string;
    signal?: string;
    researchRunId?: string;
    signalId?: string;
    socialProof?: string;
  }) =>
    gatewayFetch<PreflightResult>('/ai/generate-preflight', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  /**
   * Record what the seller did with generated copy. Fire-and-forget: the server
   * records best-effort and a lost event must never disrupt the user.
   */
  generationFeedback: (data: {
    feature: 'generate' | 'sequences';
    action:
      | 'accepted'
      | 'edited'
      | 'regenerated'
      | 'discarded'
      | 'copied'
      | 'sent'
      | 'alternative_selected'
      | 'liked'
      | 'disliked';
    campaignId?: string;
    researchRunId?: string;
    signalId?: string;
    framework?: string;
    admissionStatus?: string;
    evidenceLevel?: string;
    originalText?: string;
    editedText?: string;
    reason?: string;
    messageBriefId?: string;
    generatedEmailId?: string;
    /** 1-based; omit or 0 for the primary. */
    variantIndex?: number;
  }) =>
    gatewayFetch<{ recorded: boolean; editRatio: number | null }>('/ai/generation-feedback', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  /**
   * Saved generations, and the verdict on them.
   *
   * Unlike generationFeedback these are not fire-and-forget: a vote is a
   * deliberate action with visible state, so a failure has to surface.
   */
  generatedEmails: (params: { limit?: number; before?: string; vote?: 'liked' | 'disliked' | 'unvoted' } = {}) => {
    const query = new URLSearchParams();
    if (params.limit) query.set('limit', String(params.limit));
    if (params.before) query.set('before', params.before);
    if (params.vote) query.set('vote', params.vote);
    const suffix = query.toString();
    return gatewayFetch<{ items: GeneratedEmailRecord[] }>(
      `/ai/generated-emails${suffix ? `?${suffix}` : ''}`,
    );
  },

  generatedEmail: (id: string) => gatewayFetch<GeneratedEmailRecord>(`/ai/generated-emails/${id}`),

  voteGeneratedEmail: (
    id: string,
    data: {
      liked: boolean;
      reason?: string;
      /** Super-admin only; the gateway returns 403 for anyone else. */
      correctedEmails?: GeneratedEmailContent[];
    },
  ) =>
    gatewayFetch<GeneratedEmailRecord>(`/ai/generated-emails/${id}/vote`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  // targetRole/targetIndustry come from the buyer-segment work; prospectProfile
  // from the Apollo LinkedIn enrichment on main. Both sides of the merge.
  research: (data: {
    company: string;
    prospectName?: string;
    prospectUrl?: string;
    targetRole?: string;
    targetIndustry?: string;
    campaignId?: string;
    language?: string;
    forceRefresh?: boolean;
  }) =>
    gatewayFetch<{
      data: ResearchResult;
      model: string | null;
      sources?: SignalSource[];
      cached?: boolean;
      runId?: string;
      prospectProfile?: ProspectProfile | null;
    }>('/ai/research', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  researchHistory: (params?: { page?: number; limit?: number; company?: string }) => {
    const q = new URLSearchParams();
    if (params?.page) q.set('page', String(params.page));
    if (params?.limit) q.set('limit', String(params.limit));
    if (params?.company) q.set('company', params.company);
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

  // The live in-call coach tip. `hint: null` covers every uninteresting outcome — throttled, prompt
  // not loaded, provider failed — because a hint must never surface as an error on a live call.
  coachHint: (
    data: {
      callType: CallType;
      uiLanguage: string;
      transcript: { role: 'rep' | 'prospect'; content: string }[];
      campaignId?: string;
      callSessionId?: string;
    },
    signal?: AbortSignal,
  ) =>
    gatewayFetch<{ hint: string | null; model?: string; throttled?: true; retryInMs?: number }>('/ai/coach-hint', {
      method: 'POST',
      body: JSON.stringify(data),
      signal,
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

  // `signal` ties the upload to the turn that asked for it, like `tts` and `chatStream`. Without it an
  // aborted turn (barge-in, End Call) left the multipart POST running, and its later network failure
  // arrived as a bare `TypeError` the turn could no longer recognise as its own abort (E14).
  transcribe: async (audioBlob: Blob, language?: string, signal?: AbortSignal): Promise<{ text: string }> => {
    const formData = new FormData();
    // Append language BEFORE the file so the gateway has it in data.fields while streaming
    // the file part. Biases Whisper to the call language → no cross-language hallucinations.
    if (language) formData.append('language', language);
    formData.append('file', audioBlob, 'audio.webm');

    const res = await fetch(`${GATEWAY_URL}/ai/transcribe`, {
      method: 'POST',
      body: formData,
      signal,
      credentials: 'include',
    });

    if (!res.ok) throw new GatewayError(res.status, 'TRANSCRIBE_ERROR', 'Transcription failed');
    return res.json() as Promise<{ text: string }>;
  },

  // C6a — the streaming-STT uplink (ws/wss derived from the gateway origin). No token: the Better
  // Auth session cookie is scoped to the parent domain, so the browser attaches it to the upgrade
  // request the same way `credentials: 'include'` does for fetch.
  transcribeStreamUrl: (): string => `${GATEWAY_URL.replace(/^http/, 'ws')}/ai/transcribe/stream`,

  tts: async (text: string, params: TtsParams, signal?: AbortSignal): Promise<Blob> => {
    const res = await fetch(`${GATEWAY_URL}/ai/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(ttsBody(text, params)),
      signal,
      credentials: 'include',
    });

    if (!res.ok) throw new GatewayError(res.status, 'TTS_ERROR', 'Text-to-speech failed');
    return res.blob();
  },

  ttsFetch: async (text: string, params: TtsParams, signal?: AbortSignal): Promise<Response> => {
    const res = await fetch(`${GATEWAY_URL}/ai/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(ttsBody(text, params)),
      signal,
      credentials: 'include',
    });

    if (!res.ok) throw new GatewayError(res.status, 'TTS_ERROR', 'Text-to-speech failed');
    return res;
  },

  // Streaming TTS (Phase C). Same request contract as /ai/tts; the reply is either raw PCM chunks
  // (`audio/pcm;rate=…`) when the HD engine streams, or a whole `audio/mpeg` clip on any fallback —
  // the caller branches on the response Content-Type.
  ttsStream: async (text: string, params: TtsParams, signal?: AbortSignal): Promise<Response> => {
    const res = await fetch(`${GATEWAY_URL}/ai/tts/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(ttsBody(text, params)),
      signal,
      credentials: 'include',
    });

    if (!res.ok) throw new GatewayError(res.status, 'TTS_ERROR', 'Text-to-speech failed');
    return res;
  },

  // Pre-recorded Train assets — the gateway picks the engine folder server-side (see train-assets.ts).
  // A missing clip returns 404 → resolve to null so the caller degrades gracefully (opener → live path,
  // filler → skip) instead of throwing.
  // callSessionId makes the pack follow the engine pinned on the call (Phase E), so a Standard-tier call
  // never plays an HD-voiced clip against a Standard live voice.
  opener: async (params: { language: string; gender: Gender; callSessionId?: string }): Promise<Blob | null> => {
    const qs = new URLSearchParams({
      language: params.language,
      gender: params.gender,
      ...(params.callSessionId ? { callSessionId: params.callSessionId } : {}),
    });
    const res = await fetch(`${GATEWAY_URL}/ai/opener?${qs}`, {
      credentials: 'include',
    });
    if (res.status === 404) return null;
    if (!res.ok) throw new GatewayError(res.status, 'OPENER_ERROR', 'Opener fetch failed');
    return res.blob();
  },

  filler: async (params: {
    language: string;
    gender: Gender;
    bucket: 'cold' | 'neutral' | 'warm';
    variant: number;
    callSessionId?: string;
  }): Promise<Blob | null> => {
    const qs = new URLSearchParams({
      language: params.language,
      gender: params.gender,
      bucket: params.bucket,
      variant: String(params.variant),
      ...(params.callSessionId ? { callSessionId: params.callSessionId } : {}),
    });
    const res = await fetch(`${GATEWAY_URL}/ai/filler?${qs}`, {
      credentials: 'include',
    });
    if (res.status === 404) return null;
    if (!res.ok) throw new GatewayError(res.status, 'FILLER_ERROR', 'Filler fetch failed');
    return res.blob();
  },

  chatStream: async function* (
    data: ChatRequestBody,
    signal?: AbortSignal,
  ): AsyncGenerator<ChatStreamEvent> {
    const res = await fetch(`${GATEWAY_URL}/ai/chat/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
      signal,
      credentials: 'include',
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

  /**
   * The signed-in user's whole daily activity history — the dashboard's only data source.
   *
   * Returns only days that had activity, so the calendar fills the gaps itself rather than the
   * endpoint shipping ~340 empty rows to say nothing happened.
   */
  getActivity: () => gatewayFetch<{ days: ActivityDay[] }>('/usage/activity'),

  getAdminUsage: () => gatewayFetch<unknown[]>('/admin/usage'),

  getTenantUsage: (tenantId: string) =>
    gatewayFetch<UsageDaily[]>(`/admin/tenants/${tenantId}/usage`),

  getLatency: (days = 7) =>
    gatewayFetch<{ days: number; rows: LatencyRow[] }>(`/admin/latency?days=${days}`),

  getGenerateQuality: (days = 7) =>
    gatewayFetch<GenerateQualityResponse>(`/admin/generate-quality?days=${days}`),

  getSpend: (days = 30) => gatewayFetch<SpendResponse>(`/admin/spend?days=${days}`),
};

/** One model's share of AI spend. `costUsd` counts only events whose provider reported a price. */
export interface SpendRow {
  model: string;
  provider: string;
  costUsd: number;
  events: number;
  pricedEvents: number;
}

export interface SpendResponse {
  days: number;
  models: SpendRow[];
  totalCostUsd: number;
}

/** The text model the gateway is running. `source: 'env'` means nobody has overridden the default. */
export interface TextModelSlot {
  model: string;
  routing?: { fallbacks?: string[]; sort?: 'price' | 'throughput' };
  source: 'db' | 'env';
}

/** `provider` is the gateway's AI_TEXT_PROVIDER — a model id is only valid for one of them. */
export interface ModelConfigResponse {
  text: TextModelSlot;
  provider: 'openai' | 'openai-compatible' | 'cartesia' | 'mock';
}

export const modelConfigApi = {
  get: () => gatewayFetch<ModelConfigResponse>('/admin/model-config'),

  set: (text: { model: string; fallbacks: string[]; sort: 'price' | 'throughput' | null }) =>
    gatewayFetch<ModelConfigResponse>('/admin/model-config', {
      method: 'PUT',
      body: JSON.stringify({ text }),
    }),
};

/** Counts keyed by segment value, e.g. { send: 12, wrong_owner: 3 }. */
export type QualityCounts = Record<string, number>;

export interface QualitySummary {
  total: number;
  suppressed: number;
  failedValidation: number;
  retried: number;
  signalResolved: number;
  byAdmissionStatus: QualityCounts;
  byAdmissionReason: QualityCounts;
  byEvidenceLevel: QualityCounts;
  byOwnerFit: QualityCounts;
  byCapabilityFit: QualityCounts;
  byProofFit: QualityCounts;
  byFeature: QualityCounts;
  hardViolations: QualityCounts;
  softViolations: QualityCounts;
  gateSeen: boolean;
}

/** Seller behaviour — the only human judgement in the dataset. */
export interface FeedbackSummary {
  total: number;
  byAction: QualityCounts;
  acceptedUnchanged: number;
  /** Mean across edited outputs only; null when nothing was edited. */
  meanEditRatio: number | null;
  byEvidenceLevel: Record<string, QualityCounts>;
  /** Output the admission policy would have blocked, that sellers kept anyway. */
  keptDespiteBlockingStatus: number;
}

export interface GenerateQualityResponse {
  days: number;
  rowCount: number;
  /** True when the row cap was hit, so the window is incomplete. */
  truncated: boolean;
  summary: QualitySummary;
  trend: {
    earlier: QualitySummary;
    later: QualitySummary;
    /** Positive means that violation is becoming more frequent. */
    hardViolationDelta: QualityCounts;
  };
  feedback: FeedbackSummary;
}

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
  getAll: (params?: { page?: number; limit?: number; callType?: CallType }) => {
    const q = new URLSearchParams();
    if (params?.page) q.set('page', String(params.page));
    if (params?.limit) q.set('limit', String(params.limit));
    if (params?.callType) q.set('callType', params.callType);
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
  // gender is persisted so a resumed draft keeps the prospect's voice (it drives server-side voice
  // resolution); without it a resumed call silently switches to the female voice.
  persona: { name: string; title: string; company: string; personality?: Personality; gender?: Gender };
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

// E15 — the A/B arm this call runs in, per experiment. Decided by the gateway at call start from the
// tenant's settings; the client only obeys it.
export interface ExperimentArms {
  fillers: 'on' | 'off';
}

// Phase E — what the gateway grants at call start: the id every later TTS request quotes, the audio tier
// the rep actually got (HD = Cartesia, Standard = OpenAI), and the designed-silence configuration.
export interface CallSessionStart {
  callSessionId: string;
  ttsEngine: 'cartesia' | 'openai';
  audioTier: 'hd' | 'standard';
  // Absent only from a gateway that predates E15.
  arms?: ExperimentArms;
  idle: {
    nudgeMs: number;
    hangupMs: number;
    maxOpenMicMs: number;
    nudgeText: string;
    signOffText: string;
  };
}

export const trainSessionApi = {
  // Reserve an HD-audio channel and pin the engine for the call. Must complete before the opener plays.
  startSession: (data: {
    callType: CallType;
    persona: CallSessionSnapshot['persona'];
    language: string;
    difficulty: Difficulty;
    campaignId?: string;
  }) =>
    gatewayFetch<CallSessionStart>('/ai/call-session/start', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  heartbeat: (callSessionId: string) =>
    gatewayFetch<{ alive: boolean }>('/ai/call-session/heartbeat', {
      method: 'POST',
      body: JSON.stringify({ callSessionId }),
    }),

  saveSession: (data: CallSessionSnapshot) =>
    gatewayFetch<{ id: string }>('/ai/call-session', {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  // The call the rep never finished, so Train can offer a coach report or delete it. Returns null
  // unless the transcript has something coachable in it.
  getAbandonedSession: () =>
    gatewayFetch<{ session: ActiveCallSession | null }>('/ai/call-session/abandoned'),

  /**
   * Give up the call because the tab is going away. Fire-and-forget by construction: the page is
   * being torn down, so there is nobody left to await a response or retry.
   *
   * `sendBeacon` rather than `fetch`, and `text/plain` rather than JSON: the gateway is a different
   * origin, and a JSON body would make this a non-simple request needing a CORS preflight that a
   * closing page cannot complete. `text/plain` is CORS-safelisted, so it goes out with none — and
   * the session cookie still rides along. Returns false when the browser refused to queue it.
   */
  releaseSessionOnUnload: (
    usage?: { durationMs?: number; mode?: 'http'; bargeInCount?: number },
    // E15 — so the completion row carries the call's A/B arms.
    callSessionId?: string,
  ) => {
    if (typeof navigator === 'undefined' || !navigator.sendBeacon) return false;
    const body = new Blob(
      [JSON.stringify({ usage: usage ?? {}, ...(callSessionId ? { callSessionId } : {}) })],
      { type: 'text/plain' },
    );
    return navigator.sendBeacon(`${GATEWAY_URL}/ai/call-session/release`, body);
  },

  completeSession: (usage?: {
    tokensIn?: number;
    tokensOut?: number;
    model?: string;
    durationMs?: number;
    // `realtime` survives the lane's removal (2026-09-22) only for a tab that was already mid-call
    // when the deploy landed: its media path is browser↔OpenAI, so it finishes and posts this.
    // Narrowing the union would turn that graceful tail into a 400 on the last request of a call.
    mode?: 'realtime' | 'http';
    fallbackReason?: string;
    hintCount?: number;
    bargeInCount?: number;
    abandoned?: boolean;
  }, callSessionId?: string) =>
    gatewayFetch<{ success: boolean }>('/ai/call-session/complete', {
      method: 'POST',
      // E15 — `callSessionId` only matters when there is a usage row to stamp with the call's arms.
      body: JSON.stringify(usage ? { usage, ...(callSessionId ? { callSessionId } : {}) } : {}),
    }),
};

// --- Prompt endpoints (read-only; prompts live in the sdr_rp_prompts repo) ---
export type PromptRow = {
  promptKey: string;
  promptText: string;
  updatedAt: string;
};

export const trainPromptsApi = {
  getGlobalDefaults: () =>
    gatewayFetch<{ promptsVersion: string; prompts: PromptRow[] }>('/admin/train-prompts'),
};

export type AiPromptRow = {
  promptKey: string;
  promptText: string;
  category: string;
  description: string | null;
  updatedAt: string;
  /**
   * Runtime usage from the gateway's prompt registry. An empty `routes` means
   * nothing reads this prompt, so editing it cannot change behaviour.
   */
  usage?: {
    routes: string[];
    placeholders: string[];
    note?: string;
    /** Tokens in the text that no route supplies; they render empty. */
    unsuppliedPlaceholders: string[];
  };
};

export const aiPromptsApi = {
  list: () => gatewayFetch<{ promptsVersion: string; prompts: AiPromptRow[] }>('/admin/ai-prompts'),
};

// --- Campaign endpoints ---
export const campaignApi = {
  list: () => gatewayFetch<Campaign[]>('/campaigns'),

  get: (id: string) => gatewayFetch<Campaign>(`/campaigns/${id}`),

  /** Whether this campaign has the context Generate needs, and which gap first. */
  getReadiness: (id: string) => gatewayFetch<CampaignReadiness>(`/campaigns/${id}/readiness`),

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
    const res = await fetch(`${GATEWAY_URL}/problem-reports`, {
      method: 'POST',
      body: form,
      credentials: 'include',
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

  list: async (params?: { page?: number; limit?: number }) => {
    const q = new URLSearchParams();
    if (params?.page) q.set('page', String(params.page));
    if (params?.limit) q.set('limit', String(params.limit));
    const qs = q.toString();
    const res = await gatewayFetch<{
      data: ProblemReport[];
      total: number;
      page: number;
      limit: number;
    }>(`/problem-reports${qs ? `?${qs}` : ''}`);

    // The gateway returns a signed, path-only screenshot URL; make it absolute
    // so <img src> resolves against the gateway rather than the app origin.
    return {
      ...res,
      data: res.data.map((r) => ({
        ...r,
        screenshotUrl: r.screenshotUrl ? `${GATEWAY_URL}${r.screenshotUrl}` : null,
      })),
    };
  },

  remove: (id: string) => gatewayFetch<void>(`/problem-reports/${id}`, { method: 'DELETE' }),
};

export type LeadTeamSize = '1-10' | '11-50' | '51-200' | '200+';
export type LeadStatus = 'new' | 'contacted' | 'qualified' | 'won' | 'lost';

export interface LeadApplication {
  id: string;
  fullName: string;
  email: string;
  company: string;
  teamSize: LeadTeamSize;
  phone: string | null;
  message: string;
  locale: string | null;
  pageUrl: string | null;
  status: LeadStatus;
  createdAt: string;
}

export interface LeadApplicationInput {
  fullName: string;
  email: string;
  company: string;
  teamSize: LeadTeamSize;
  phone?: string;
  message: string;
  locale?: string;
  pageUrl?: string;
}

export type InvitePreview =
  | { valid: true; organisation: string | null; email: string; name: string | null }
  | { valid: false; reason: 'expired' | 'unknown' };

/**
 * The accept-invite page's two calls. Both are unauthenticated by definition — the caller is
 * somebody who does not have an account yet — and both authenticate with the one-time token from
 * their own URL. See `gateway/src/services/invite.service.ts` for what that token is allowed to
 * unlock.
 */
export const invitesApi = {
  preview: (token: string) =>
    gatewayFetch<InvitePreview>('/invites/preview', {
      method: 'POST',
      body: JSON.stringify({ token }),
    }),

  /** Set the invitee's own name. Called *before* the password, so the first session carries it. */
  setName: (token: string, fullName: string) =>
    gatewayFetch<void>('/invites/name', {
      method: 'POST',
      body: JSON.stringify({ token, fullName }),
    }),
};

/** The extra fields the gateway attaches to a DEMO_QUOTA_EXHAUSTED error. */
interface DemoQuotaError {
  code?: string;
  message?: string;
  feature?: DemoQuotaFeature;
  used?: number;
  limit?: number;
}

export type DemoQuotaFeature = 'calls' | 'emails' | 'researches' | 'tokens';

export type DemoJobRole = 'sdr' | 'ae' | 'sales_manager' | 'head_of_sales' | 'founder' | 'other';

export interface DemoSignupInput {
  fullName: string;
  email: string;
  jobRole: DemoJobRole;
  company: string;
  country: string;
  consent: true;
  locale?: string;
  referrer?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmTerm?: string;
  utmContent?: string;
  landingPath?: string;
}

export interface DemoActivateResponse {
  demo: boolean;
  redirect: string;
  quota?: { calls: number; emails: number; researches: number; tokens: number };
}

export type DemoQuotaResponse =
  | { selfServeDemo: false }
  | {
      selfServeDemo: true;
      used: { calls: number; emails: number; researches: number };
      granted: { calls: number; emails: number; researches: number; tokens: number };
    };

export interface DemoSignupRow {
  id: string;
  email: string;
  fullName: string;
  jobRole: DemoJobRole;
  company: string;
  country: string;
  locale: string | null;
  referrer: string | null;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  landingPath: string | null;
  status: 'pending' | 'activated' | 'existing_user' | 'exhausted' | 'converted' | 'blocked';
  userId: string | null;
  verifiedAt: string | null;
  createdAt: string;
  hasOverride: boolean;
  used: { calls: number; emails: number; researches: number };
  granted: { calls: number; emails: number; researches: number; tokens: number };
}

export type DemoSignupStatus = DemoSignupRow['status'];

export const demoApi = {
  // Public — the visitor has no session yet. Same reasoning as leadApplicationsApi.
  signup: (input: DemoSignupInput) =>
    gatewayFetch<{ ok: true }>('/demo/signup', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  /** Runs right after the OTP set the session cookie, before public.users exists. */
  activate: () => gatewayFetch<DemoActivateResponse>('/demo/activate', { method: 'POST' }),

  /** What the signed-in demo user has left. `selfServeDemo: false` on any other tenant. */
  quota: () => gatewayFetch<DemoQuotaResponse>('/demo/quota'),

  contactSales: (input: {
    teamSize: LeadTeamSize;
    message: string;
    phone?: string;
    locale?: string;
  }) =>
    gatewayFetch<{ id: string }>('/demo/contact-sales', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  listSignups: (params?: { page?: number; limit?: number }) => {
    const q = new URLSearchParams();
    if (params?.page) q.set('page', String(params.page));
    if (params?.limit) q.set('limit', String(params.limit));
    const qs = q.toString();
    return gatewayFetch<{
      data: DemoSignupRow[];
      total: number;
      page: number;
      limit: number;
    }>(`/demo/signups${qs ? `?${qs}` : ''}`);
  },

  updateSignupStatus: (id: string, status: DemoSignupStatus) =>
    gatewayFetch<{ id: string; status: DemoSignupStatus }>(`/demo/signups/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  /** `null` clears an override back to the tenant default; omitting a key leaves it alone. */
  setQuota: (
    userId: string,
    grant: {
      calls?: number | null;
      emails?: number | null;
      researches?: number | null;
      tokens?: number | null;
      notes?: string | null;
    },
  ) =>
    gatewayFetch<{ ok: true }>(`/demo/quota/${userId}`, {
      method: 'PATCH',
      body: JSON.stringify(grant),
    }),
};

export const leadApplicationsApi = {
  // Public — the visitor submitting this has no session. gatewayFetch still fits:
  // it only throws on 401, so an anonymous request is not mistaken for an expired one.
  submit: (input: LeadApplicationInput) =>
    gatewayFetch<{ id: string }>('/lead-applications', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  list: (params?: { page?: number; limit?: number }) => {
    const q = new URLSearchParams();
    if (params?.page) q.set('page', String(params.page));
    if (params?.limit) q.set('limit', String(params.limit));
    const qs = q.toString();
    return gatewayFetch<{
      data: LeadApplication[];
      total: number;
      page: number;
      limit: number;
    }>(`/lead-applications${qs ? `?${qs}` : ''}`);
  },

  updateStatus: (id: string, status: LeadStatus) =>
    gatewayFetch<LeadApplication>(`/lead-applications/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
};

export type ChatStreamEvent =
  | { type: 'token'; text: string }
  | { type: 'done'; warmthDelta: number; prospectResponse: string; model: string }
  | { type: 'error'; message: string };

