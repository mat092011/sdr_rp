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

export interface TenantSettings {
  features?: Record<string, boolean>;
  demoLimits?: DemoLimits;
  theme?: Record<string, string>;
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
  llmTtfbMs?: number;
  llmTotalMs?: number;
  ttsTtfbMs?: number;
  aiMs?: number;
  // ─── Phase 1 metrics ───
  warmthParsed?: boolean;
  model?: string;
  personality?: string;
  difficulty?: number;
  mode?: 'realtime' | 'http' | 'text' | 'web_search';
  durationMs?: number;
  warmthToolCalls?: number;
  fallbackReason?: string;
  hintCount?: number;
  // ─── Phase 2 metrics ───
  cacheHit?: boolean;
  retryCount?: number;
  turnFailed?: boolean;
  bargeInCount?: number;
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
  | 'assistant_turn';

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

// ── Agent Creator (Phase 1a foundation) ──────────────────────────────────

// An Agent extends the Campaign Card. New agents always start approval_required;
// the switch to 'auto' is user-triggered and gated by graduationCriteria.
export type AgentSendAutonomy = 'approval_required' | 'auto';

// A single canDo / cannotDo boundary rule. cannotDo rules are enforced by the
// Phase 1c pre-send gate, not just declared. `topic` is the classifier target
// (e.g. 'pricing', 'roadmap', 'custom_terms'); `detail` is human-facing config.
export interface AgentBoundaryRule {
  topic: string;
  detail?: string;
}

// User-defined graduation thresholds. All optional; only the ones the customer
// sets are tracked. An agent becomes graduation-eligible once every set
// threshold is met — the user still confirms the switch to 'auto'.
export interface GraduationCriteria {
  minSendCount?: number;
  minPositiveReplyRate?: number; // 0..1
  minDaysActive?: number;
}

// Global, signal-based segment reference type (segment_types table).
export interface SegmentType {
  key: string;
  label: string;
  description: string | null;
  sortOrder: number;
  isActive: boolean;
}

// One authoritative row per (tenant, leadKey): who currently owns this person
// and the cooldown window after they exit a sequence.
export interface LeadLedgerEntry {
  id: string;
  tenantId: string;
  leadKey: string;
  activeAgentId: string | null;
  cooldownUntil: string | null;
  firstSeenAt: string;
  lastExitedAt: string | null;
  updatedAt: string;
}

// Append-only agent activity. Free-text at the DB layer; this union is the
// app-side source of truth for known types (extend as later phases add them).
export type AgentActivityType =
  | 'lead_claimed'
  | 'lead_released'
  | 'lead_claim_blocked'
  | 'research_run'
  | 'email_sent'
  | 'email_pending_review'
  | 'call_ready'
  | 'reply_received'
  | 'reply_classified'
  | 'autonomy_changed'
  | 'graduation_eligible'
  | 'qa_sample';

export type AgentActivityActor = 'system' | 'user';

export interface AgentActivity {
  id: string;
  tenantId: string;
  agentId: string | null;
  leadKey: string | null;
  leadId: string | null;
  actor: AgentActivityActor;
  activityType: string;
  payload: Record<string, unknown>;
  createdAt: string;
}

// Default cooldown (days) before a released lead can re-enter a sequence.
export const DEFAULT_LEAD_COOLDOWN_DAYS = 14;

// ── Agent Creator (Phase 1b) — sequence engine ───────────────────────────

export type StepType = 'research' | 'email' | 'call' | 'wait' | 'branch';

// Engagement signals a Branch step can route on (populated by the sending
// vendor in Phase 1d).
export type EngagementSignal =
  | 'opened'
  | 'clicked'
  | 'replied'
  | 'no_response'
  | 'unsubscribed';

export interface ResearchStepConfig {
  // If the newest research for the company is younger than this, reuse it
  // instead of running again ("if nothing material changed, say so").
  forceRefreshDays?: number;
}
export interface EmailStepConfig {
  emailNumber: number; // 1..5 — which email of the generated sequence this step emits
}
export interface CallStepConfig {
  callType?: string;
  teleprompterRef: null; // Phase-2 stub; Call steps are always human-required
}
export interface WaitStepConfig {
  delayDays: number;
}
export interface BranchCondition {
  signal: EngagementSignal;
  targetStepOrder: number;
}
export interface BranchStepConfig {
  conditions: BranchCondition[];
  defaultTargetStepOrder?: number;
}

export type StepConfig =
  | ResearchStepConfig
  | EmailStepConfig
  | CallStepConfig
  | WaitStepConfig
  | BranchStepConfig;

export interface SequenceStep {
  id: string;
  tenantId: string;
  agentId: string;
  stepOrder: number;
  stepType: StepType;
  config: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export type LeadSequenceStatus =
  | 'active'
  | 'waiting'
  | 'blocked_research'
  | 'paused_reply'
  | 'paused_approval'
  | 'completed'
  | 'exited';

export interface LeadSequenceState {
  id: string;
  tenantId: string;
  agentId: string;
  leadId: string;
  leadKey: string;
  currentStepOrder: number | null;
  status: LeadSequenceStatus;
  nextRunAt: string | null;
  pauseReason: string | null;
  lastResearchRunId: string | null;
  createdAt: string;
  updatedAt: string;
}

// ── Agent Creator (Phase 1c) — safety + autonomy ──────────────────────────

// Content routed for sending. Kept minimal so the gate is reusable across
// email drafts and (later) reply responses.
export interface SendableContent {
  subject?: string;
  body: string;
}

// Result of the cannotDo pre-send gate. mustReview forces human review
// regardless of the agent's send_autonomy when a forbidden topic is matched.
export interface PreSendDecision {
  mustReview: boolean;
  matchedTopics: string[];
  // 'clean' = nothing matched; 'blocked' = a cannotDo topic matched.
  verdict: 'clean' | 'blocked';
}

// Pluggable classifier. The default is a conservative heuristic; the
// sandbox-validated classifier is dropped in behind this same shape later
// without touching the enforcement hook.
export interface CannotDoClassifier {
  // Returns the cannotDo topics the content appears to touch.
  match(content: SendableContent, topics: string[]): string[];
}

// Aggregated stats an agent's graduation criteria are evaluated against.
export interface AgentStats {
  sendCount: number;
  positiveReplyRate: number; // 0..1
  daysActive: number;
}

export interface GraduationEvaluation {
  eligible: boolean;
  // Per-criterion pass/fail, only for criteria the customer actually set.
  checks: Array<{ criterion: keyof GraduationCriteria; required: number; actual: number; met: boolean }>;
}

export interface ContentQaSample {
  id: string;
  tenantId: string;
  agentId: string;
  emailId: string | null;
  leadKey: string | null;
  score: number | null;
  threshold: number;
  flagged: boolean;
  notes: string | null;
  sampledAt: string;
  scoredAt: string | null;
}

// Default spot-check rate for QA sampling of auto-sent content.
export const DEFAULT_QA_SAMPLE_RATE = 0.2;
export const DEFAULT_QA_THRESHOLD = 3;

// ── Agent Creator (Phase 1d) — sending + replies ──────────────────────────

// One outbound email to send through the vendor. Recipient identity stays
// vendor-side; the gateway references the lead, not a raw address.
export interface OutboundEmail {
  tenantId: string;
  agentId: string;
  leadId: string | null;
  leadKey: string | null;
  toEmail: string;
  subject: string;
  body: string;
}

export interface SendResult {
  providerMessageId: string;
  status: 'sent' | 'failed';
  error?: string;
}

// Normalized inbound reply parsed from a vendor webhook. providerMessageId ties
// it back to the outbound_messages row it answers.
export interface InboundReply {
  provider: string;
  providerMessageId: string | null;
  leadKey: string | null;
  text: string;
}

// Decrypted mailbox connection used by an SMTP/IMAP provider to send + poll.
export interface MailboxCredentials {
  fromEmail: string;
  fromName: string | null;
  smtpHost: string;
  smtpPort: number;
  smtpSecure: boolean;
  imapHost: string;
  imapPort: number;
  authUser: string;
  password: string;
}

// Extra context a provider may need per send (e.g. which mailbox to send from).
export interface SendContext {
  mailbox?: MailboxCredentials;
  // In-reply-to threading target so follow-up emails thread correctly.
  inReplyTo?: string;
  // One-click unsubscribe URL → List-Unsubscribe headers (deliverability + compliance).
  unsubscribeUrl?: string;
}

// Result of an IMAP poll: new replies + the highest UID processed (cursor).
export interface PollResult {
  replies: InboundReply[];
  lastUid?: number;
}

// The pluggable sending provider. `replyMode` declares how replies arrive:
// 'push' (vendor webhook → parseReplyWebhook) or 'poll' (IMAP → pollReplies).
// The mock is push; the SMTP/IMAP adapter is poll; Instantly/Smartlead push.
export interface SendingProvider {
  readonly name: string;
  readonly replyMode: 'push' | 'poll';
  send(email: OutboundEmail, ctx?: SendContext): Promise<SendResult>;
  // Present when replyMode === 'push'.
  parseReplyWebhook?(payload: unknown): InboundReply;
  // Present when replyMode === 'poll'.
  pollReplies?(mailbox: MailboxCredentials, sinceUid?: number): Promise<PollResult>;
}

export type ReplyClassification =
  | 'positive'
  | 'objection'
  | 'out_of_office'
  | 'unsubscribe'
  | 'unclear';

// How a classified reply was handled by the router.
export type ReplyHandling = 'escalated' | 'suppressed' | 'rescheduled' | 'ignored';

export type OutboundStatus = 'pending_review' | 'approved' | 'sent' | 'failed' | 'suppressed';

// ── Phase 2 — Live-Call Teleprompter ──────────────────────────────────────

export type TeleprompterSource = 'browser' | 'dialer';
export type TeleprompterStatus = 'active' | 'ended';
export type TranscriptSpeaker = 'rep' | 'prospect';

export interface TranscriptSegment {
  speaker: TranscriptSpeaker;
  text: string;
  at: string; // ISO timestamp
}

export type CueKind = 'objection' | 'answer' | 'question' | 'proof' | 'warning';

export interface Cue {
  kind: CueKind;
  text: string;
  at?: string;
}

export interface TeleprompterSession {
  id: string;
  tenantId: string;
  userId: string;
  agentId: string | null;
  leadId: string | null;
  researchRunId: string | null;
  source: TeleprompterSource;
  status: TeleprompterStatus;
  transcript: TranscriptSegment[];
  cues: Cue[];
  startedAt: string;
  endedAt: string | null;
  updatedAt: string;
}

// Research context the cue engine grounds cues in.
export interface CueContext {
  company?: string | null;
  overview?: string | null;
  outreachAngle?: string | null;
  signals?: { summary: string; relevance?: string }[];
}
