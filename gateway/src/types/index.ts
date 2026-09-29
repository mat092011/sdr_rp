export type UserRole = 'owner' | 'admin' | 'user' | 'superadmin';
export type TenantPlan = 'demo' | 'starter' | 'pro' | 'enterprise';
export type CampaignStatus = 'draft' | 'confirmed' | 'active' | 'completed';

export interface CampaignResearchEntry {
  id: string;
  campaignId: string;
  targetCompany: string;
  prospectUrl: string | null;
  overview: string | null;
  signals: unknown[];
  isPrimary: boolean;
  researchRunId: string | null;
  createdAt: string;
}

export interface CampaignEmail {
  id: string;
  campaignId: string;
  prospectName: string | null;
  prospectTitle: string | null;
  prospectCompany: string | null;
  framework: string | null;
  content: string;
  createdAt: string;
}

export interface UserContext {
  id: string;
  // null when the user's tenant was deleted (they are "unassigned"). The tenant
  // plugin resolves super-admins to the platform tenant and rejects everyone
  // else with TENANT_UNASSIGNED before route handlers run.
  tenantId: string | null;
  email: string;
  role: UserRole;
}

export interface DemoLimits {
  emailsPerDay: number;
  researchesPerDay: number;
  callsPerDay: number;
  tokensPerDay: number;
}

/**
 * The self-serve demo's per-user, whole-of-life allowance.
 *
 * Deliberately not `DemoLimits`: those are per tenant and reset at UTC midnight,
 * which is the opposite of what this is for. A demo user gets this much, ever,
 * and only a super-admin can grant more (demo_user_quota).
 */
export interface DemoUserQuota {
  calls: number;
  emails: number;
  researches: number;
  tokens: number;
}

// E15 — the arm a call runs in, per experiment. `off` must be byte-identical to the path before the
// feature existed. Keep in sync with db/migrations/0027_call_session_experiment_arms.sql.
export type ExperimentArm = 'on' | 'off';
export interface ExperimentArms {
  // C1e: the filler bank played while the prospect "thinks".
  fillers: ExperimentArm;
}

export interface TenantSettings {
  features?: Record<string, boolean>;
  demoLimits?: DemoLimits;
  // True on the shared self-serve demo tenant (slug 'demo-platform'), and what the
  // per-user lifetime quota keys off. Not `plan === 'demo'`: that would impose a
  // lifetime cap on the bespoke pilot tenants, which are billed and are not this.
  selfServeDemo?: boolean;
  demoUserQuota?: Partial<DemoUserQuota>;
  theme?: Record<string, string>;
  // Phase E — how many of this tenant's calls may run on the HD (Cartesia) engine at the same time.
  // Absent = AI_HD_AUDIO_DEFAULT_CONCURRENCY. Calls beyond it use the Standard engine, which is cheaper
  // per minute — the cap is a quality boundary, not a spend one.
  hdAudio?: { concurrency?: number };
  // E15 — A/B switches, resolved once per call at POST /ai/call-session/start and pinned on the call.
  // Absent or unrecognised = the experiment's default arm (services/train/experiment-arms.service.ts).
  experiments?: { [K in keyof ExperimentArms]?: ExperimentArm };
  // Runtime model selection. Read *only* from the `platform` tenant row — this is a platform-wide
  // setting that happens to live on a tenant, not a per-tenant one (see services/ai/model-config.ts).
  // Absent = the AI_*_MODEL env defaults, which is the state every environment starts in.
  // Train is deliberately absent: routes/ai/chat.ts and coach.ts pin their model from env.
  aiModels?: {
    text?: { model?: string; fallbacks?: string[]; sort?: 'price' | 'throughput' };
  };
}

export interface TenantContext {
  id: string;
  name: string;
  slug: string;
  plan: TenantPlan;
  isActive: boolean;
  demoExpiresAt: string | null;
  maxUsers: number;
  settings: TenantSettings;
  demoLimits: DemoLimits;
  about: string | null;
}

export interface AiResponse {
  content: string;
  tokensIn: number;
  tokensOut: number;
  model: string;
}

export interface UsageEventMetadata {
  framework?: string;
  prospectCompany?: string;
  emailCount?: number;
  hasSignal?: boolean;
  hasSocialProof?: boolean;
  hasProspectEmail?: boolean;
  signalCount?: number;
  strongSignals?: number;
  callType?: string;
  language?: string;
  persona?: string;
  turnIndex?: number;
  turnCount?: number;
  finalWarmth?: number;
  grade?: string;
  durationSeconds?: number;
  charCount?: number;
  voice?: string;
  campaignId?: string;
  leadCount?: number;
  source?: string;
  // ─── Phase 0 latency metrics (all in ms; see docs/phase0-latency-metrics-plan.md) ───
  sttMs?: number;
  audioBytes?: number;
  // C6a: which transcript source served the turn — `batch` (POST /ai/transcribe) or
  // `deepgram-stream` (the WebSocket uplink). Nothing recorded this before, so the STT term could not
  // be measured in aggregate and measurements.md §1 had to label its own baseline "fallback path".
  sttSource?: 'batch' | 'deepgram-stream';
  // Streaming path only. `firstFinalMs` is session start → first settled segment: a null means the
  // provider returned nothing usable for the whole turn, which is the shape a broken uplink takes.
  // It is not a latency — most of it is the rep still talking.
  firstFinalMs?: number | null;
  // End of speech → transcript, corrected against the provider's audio timeline. The term that
  // replaces the 1200 ms client silence detector, and what `P2-C6c` is tested against (≤ 400 ms).
  // Its predecessor `speechFinalMs` measured wall clock from session start and was retired on
  // 2026-08-07 for reporting a speaker's pause as latency.
  speechFinalLagMs?: number | null;
  // How much audio precedes the first transcribed word — the lead-in the capture actually had, taken
  // from Deepgram's word timings. Near zero means recording started after the rep was already
  // speaking, which clips the onset; a comfortable value means capture was early and a missing first
  // word has some other cause. Added 2026-08-18 because the first-word defect had already survived
  // one confident misdiagnosis, and its own first version read the segment start instead of the
  // word's — which returns 0 for the first segment of every session and measured nothing.
  firstWordAudioMs?: number | null;
  // How the live transcript arrived rather than what it said: how many interim frames the turn
  // produced, how long the rep waited for the first one, and the longest stall between two. Together
  // they say whether jerky on-screen text is the provider pacing the stream (which only a rendering
  // change can hide) or our own jank. `interimCount` is a real 0 when none arrived; the other two are
  // null there, since 0 would claim "instant" and "never stalled".
  interimCount?: number;
  interimFirstMs?: number | null;
  interimMaxGapMs?: number | null;
  // `C6c` shadow data, recorded but not acted on: how many times provider endpointing declared the
  // rep finished, and how much more speech followed the first such call, on the audio timeline. Both
  // together are the false-cut rate that gates `C6b`. They can only be observed this way — while the
  // 1200 ms client detector still ends turns, endpointing decides nothing and cannot be measured by
  // talking. `speechFinalCount > 1` means the turn would have been cut mid-sentence.
  speechFinalCount?: number;
  speechAfterFinalMs?: number | null;
  llmTtfbMs?: number;
  llmTotalMs?: number;
  ttsTtfbMs?: number;
  aiMs?: number;
  // ─── Phase 1 metrics ───
  warmthParsed?: boolean;
  model?: string;
  personality?: string;
  difficulty?: number;
  // `realtime` is the voice assistant's; Train writes the literal `http` and, since the Realtime lane
  // was removed (2026-09-22), nothing else — but an old tab finishing a Realtime call still posts one.
  mode?: 'realtime' | 'http' | 'text' | 'web_search';
  durationMs?: number;
  fallbackReason?: string;
  hintCount?: number;
  // Discriminates a live coach-hint row from a spoken turn: both are `call_turn`, because
  // `usage_events.event_type` is CHECK-constrained. **Any hand-written `call_turn` count now needs
  // `metadata->>'kind' IS NULL` to mean "a turn the rep actually spoke".**
  kind?: 'coach_hint';
  // ─── Phase 2 metrics ───
  cacheHit?: boolean;
  retryCount?: number;
  turnFailed?: boolean;
  bargeInCount?: number;
  // ─── Wave 2 / M2 ───
  // Prompt tokens the provider served from its cache, and completion tokens it spent on hidden
  // reasoning. Written on `call_turn` only. **Absent means the provider reported nothing** — a
  // reported 0 is a different fact, and M2 reads the difference (see services/ai/usage-details.ts).
  cachedTokensIn?: number;
  reasoningTokens?: number;
  // E13: which credential slot served a Train turn — `train` (its own key) or `shared` (inherited from
  // the text credential). `ai_provider` stores the *adapter* id, identical either way, which is why a
  // live endpoint change went unnoticed for a day.
  credentialSlot?: 'train' | 'shared';
  // E15: the call these rows belong to and the A/B arms pinned on it at call start. Stamped here
  // rather than joined later, because `call_sessions` rows are swept 24 h after a call ends.
  callSessionId?: string;
  arms?: ExperimentArms;
  // ─── Generate quality telemetry ───
  // Which prompt actually governed the request, whether the context the copy
  // depends on was present, and whether the output survived validation. Without
  // these, a quality regression can't be attributed to prompt vs data vs model.
  promptKey?: string;
  hasCampaignContext?: boolean;
  retried?: boolean;
  valid?: boolean;
  /** True when the signal came from a persisted research run, not typed prose. */
  signalResolved?: boolean;
  signalId?: string;
  researchRunId?: string;
  // ─── Evidence admission ───
  // Logged on every generation, including when the gate is advisory, so the
  // policy's accuracy can be measured before it is trusted to suppress.
  admissionStatus?: string;
  admissionReason?: string;
  evidenceLevel?: string;
  ownerFit?: string;
  allowedSequenceLength?: number;
  gateEnabled?: boolean;
  /** True when generation was declined rather than attempted. */
  suppressed?: boolean;
  // ─── Capability registry ───
  // Which reviewed capability and proof unit the copy was grounded in, so
  // quality can be segmented by them rather than only by prompt and model.
  capabilityId?: string;
  capabilityFit?: string;
  proofId?: string;
  proofFit?: string;
  // ─── Deterministic output validation ───
  // Hard violations reject the copy; soft ones are heuristics kept for
  // measurement. A rising rate here is how a prompt regression shows up.
  hardViolations?: string[];
  softViolations?: string[];
  // ─── Multi-candidate ───
  // requested vs offered: the gap is how often the model returns a false choice,
  // which decides whether variants are worth their output tokens.
  variantsRequested?: number;
  variantsOffered?: number;
  variantsDroppedDuplicate?: number;
  // ─── Cartesia TTS (Phase B/B+) ───
  gender?: string;
  // The HD engine failed and the Standard engine served the request instead.
  fellBack?: boolean;
  // The HD engine has no voice for this persona at all (AI_CARTESIA_UNSUPPORTED_PERSONAS), so Standard
  // served it by design. Deliberately distinct from `fellBack` so outage rates stay meaningful.
  noHdVoice?: boolean;
  // ─── Streaming TTS (Phase C) ───
  // 'ws' = PCM streamed from the Cartesia WebSocket; 'rest' = whole-clip MP3 (any engine).
  transport?: 'ws' | 'rest';
  // The browser dropped the /ai/tts/stream request mid-stream (barge-in or navigation).
  clientAborted?: boolean;
  // ─── HD-channel admission control (Phase E) ───
  // The engine pinned on the call at start, and the tier the rep actually got. Their ratio over time is
  // the signal for whether a tenant's HD channel cap needs raising.
  ttsEngine?: 'cartesia' | 'openai';
  audioTier?: 'hd' | 'standard';
  // HD channels already in use for the tenant at the moment of the reservation.
  hdChannelsInUse?: number;
  // The call ended because the rep went silent past AI_IDLE_HANGUP_MS, not via End Call.
  abandoned?: boolean;
  // ─── LinkedIn profile enrichment ───
  // Whether a research run was given provider profile facts, and for which entity. Reported on
  // signal_researched rather than as its own event_type — usage_events has a CHECK constraint,
  // and a migration to widen it would buy nothing here.
  profileEnriched?: boolean;
  profileKind?: 'person' | 'company';
}

export type EventType =
  | 'email_generated'
  | 'sequence_generated'
  | 'signal_researched'
  | 'call_started'
  | 'call_turn'
  | 'call_completed'
  | 'transcription'
  | 'tts_generated'
  | 'campaign_chat'
  | 'leads_imported'
  | 'assistant_session_started'
  | 'assistant_turn'
  // Generation ran and cost tokens but produced nothing sendable. Deliberately
  // outside FEATURE_EVENT_TYPES in plugins/demo.plugin.ts, so the telemetry is
  // kept without charging a demo tenant for output they never received.
  | 'email_generation_failed'
  | 'sequence_generation_failed';

export type FeatureType = 'generate' | 'sequences' | 'research' | 'train' | 'campaign' | 'apollo' | 'assistant';

// ─── Apollo.io integration ──────────────────────────────────────────────────

// A person candidate returned from Apollo people search, normalized to the
// fields we need for import + research. No email/phone reveal at MVP.
export interface ApolloLeadCandidate {
  apolloPersonId: string | null;
  fullName: string | null;
  title: string | null;
  company: string | null;
  companyDomain: string | null;
  linkedinUrl: string | null;
  location: string | null;
}

// A persisted Apollo lead inside a campaign (campaign_leads table).
export interface CampaignLead extends ApolloLeadCandidate {
  id: string;
  campaignId: string;
  researchRunId: string | null;
  createdAt: string;
}

export interface ApolloSearchFilters {
  titles?: string[];
  industries?: string[];
  companySizes?: string[];
  locations?: string[];
  domains?: string[];
  page?: number;
  perPage?: number;
}

export interface ApolloSearchResult {
  leads: ApolloLeadCandidate[];
  page: number;
  perPage: number;
  totalEntries: number;
  totalPages: number;
}

// ─── LinkedIn profile enrichment ────────────────────────────────────────────
//
// Resolved through Apollo, never by fetching linkedin.com: LinkedIn's robots.txt
// disallows /in/ and logged-out requests hit an auth wall, so the URL alone tells
// the research model nothing. These facts are provider data, not web sources —
// they are context for entity resolution, never citable evidence.

export interface ProspectRole {
  title: string | null;
  organization: string | null;
  startDate: string | null;
  endDate: string | null;
  current: boolean;
}

export interface ProspectPerson {
  fullName: string | null;
  title: string | null;
  headline: string | null;
  seniority: string | null;
  departments: string[];
  location: string | null;
  linkedinUrl: string | null;
  employmentHistory: ProspectRole[];
}

export interface ProspectOrganization {
  name: string | null;
  domain: string | null;
  linkedinUrl: string | null;
  industry: string | null;
  employeeCount: number | null;
  foundedYear: number | null;
  location: string | null;
  description: string | null;
  keywords: string[];
}

export interface ProspectProfile {
  kind: 'person' | 'company';
  provider: 'apollo';
  linkedinUrl: string;
  person: ProspectPerson | null;
  organization: ProspectOrganization | null;
  fetchedAt: string;
}

export interface SequenceEmail {
  email: number;
  sendDay: number;
  type: 'Problem Email' | 'Bubble Up' | 'Make It Real' | 'Second Problem' | 'Breakup';
  subject: string;
  body: string;
}

export interface SequenceResponse {
  sequence: SequenceEmail[];
  model: string;
}

/**
 * One stored email inside a generation.
 *
 * Deliberately looser than SequenceEmail: a single-email generation has no
 * `sendDay` and no touch `type`, and history has to hold both shapes in one
 * column so a seller's list is one query rather than a merge of two.
 */
export interface GeneratedEmailContent {
  /** 1-based. The only field both features always have. */
  position: number;
  sendDay?: number;
  type?: string;
  subject?: string;
  body: string;
}

export interface AppError extends Error {
  code: string;
  statusCode: number;
}

export function createAppError(code: string, message: string, statusCode: number): AppError {
  const err = new Error(message) as AppError;
  err.code = code;
  err.statusCode = statusCode;
  return err;
}

export const DEFAULT_DEMO_LIMITS: DemoLimits = {
  emailsPerDay: 3,
  researchesPerDay: 5,
  callsPerDay: 2,
  tokensPerDay: 50000,
};

/**
 * The floor for the self-serve demo, used when the tenant row says nothing.
 *
 * It exists so the quota check can **fail closed**. `PATCH /tenants/:id` replaces
 * the settings JSON wholesale, so a super-admin editing the demo tenant without
 * sending the merged object would delete `demoUserQuota` — and if an absent
 * setting meant "unlimited", that one slip would unlock every demo user at once.
 */
export const DEFAULT_DEMO_USER_QUOTA: DemoUserQuota = {
  calls: 3,
  emails: 5,
  researches: 5,
  tokens: 300000,
};
