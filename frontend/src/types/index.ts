export type UserRole = 'owner' | 'admin' | 'user' | 'superadmin';
export type TenantPlan = 'demo' | 'starter' | 'pro' | 'enterprise';
export type CampaignStatus = 'draft' | 'confirmed' | 'active' | 'completed';
export type EmailFramework = 'A' | 'B' | 'C' | 'D';
export type CallType = 'cold_call' | 'discovery' | 'demo' | 'closing' | 'negotiation';
export type Difficulty = 1 | 2 | 3;
export type Personality = 'skeptical' | 'friendly' | 'busy' | 'analytical' | 'champion';
export type Gender = 'female' | 'male';
// Mirrors the gateway TtsVoice union (contracts.ts): legacy 6 + current gpt-4o-mini-tts voices + marin/cedar.
export type TtsVoice =
  | 'alloy' | 'ash' | 'ballad' | 'coral' | 'echo' | 'fable' | 'onyx' | 'nova' | 'sage' | 'shimmer' | 'verse'
  | 'marin' | 'cedar';
export type SignalStrength = 'strong' | 'medium' | 'weak';

export interface DemoLimits {
  emailsPerDay: number;
  researchesPerDay: number;
  callsPerDay: number;
  tokensPerDay: number;
}

export interface TenantSettings {
  features?: Record<string, boolean>;
  demoLimits?: DemoLimits;
  // True on the shared self-serve demo tenant. Where it is set, the per-day
  // demoLimits above are an abuse ceiling rather than the cap a user feels —
  // that one is per user and for life (see useDemoQuota).
  selfServeDemo?: boolean;
  theme?: Record<string, string>;
  // How many of this tenant's calls may run on the HD (Cartesia) engine at once. Absent = the platform
  // default. Calls beyond the cap use the Standard engine — a quality boundary, not a spend one.
  hdAudio?: { concurrency?: number };
  // E15 A/B arms. Written only by the super-admin switch; the gateway resolves them per call and the
  // Train client never reads them here. Absent or anything but 'off' runs the default arm ('on').
  experiments?: { fillers?: 'on' | 'off' };
}

export interface Tenant {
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
  createdAt: string;
  // E8: set on the super-admin tenants list when this tenant's TTS fell back to the Standard engine in
  // the last hour. Absent on every other endpoint that returns a tenant.
  ttsFallingBack?: boolean;
  // How many users the tenant has. Like the flag above, the super-admin list computes it and no
  // other endpoint returns it.
  userCount?: number;
}

export interface User {
  id: string;
  tenantId: string;
  email: string;
  fullName: string | null;
  role: UserRole;
  isActive: boolean;
  lastSeenAt: string | null;
  createdAt: string;
}

export interface UsageDaily {
  tenantId: string;
  date: string;
  emailsGenerated: number;
  signalsResearched: number;
  callsCompleted: number;
  tokensIn: number;
  tokensOut: number;
  activeUsers: number;
}

/**
 * One day of the signed-in user's activity, from `GET /usage/activity`.
 *
 * Only days with activity are sent. `date` is a plain `YYYY-MM-DD` string rather than a timestamp:
 * it is the day the work happened in the server's reckoning, and re-parsing it through a browser
 * timezone is the one thing that would shift a cell into the wrong column.
 */
export interface ActivityDay {
  date: string;
  calls: number;
  emails: number;
  research: number;
}

export interface SignalSource {
  title: string;
  url: string;
}

export interface Signal {
  /** Server-assigned, stable for the life of the research run. */
  id?: string;
  type: string;
  strength: SignalStrength;
  summary: string;
  suggestedFramework: EmailFramework;
  relevance: string;
  sources?: SignalSource[];
  /** True when ≥1 source matched a real web-search citation (server-verified). */
  verified?: boolean;
  /** Typed metadata. Absent on runs created before this was introduced. */
  eventDate?: string;
  sourceQuality?: 'primary' | 'reputable_secondary' | 'unknown';
  directness?: 'direct' | 'adjacent' | 'generic';
  candidateOwners?: string[];
  candidateWorkflows?: string[];
  whyNow?: string;
  /** What the event makes true for the buyer — the usable half of a signal. */
  secondOrderConsequence?: string;
  /** What this signal does NOT establish — surfaced so sellers see the gap. */
  doesNotProve?: string[];
}

export type ReadinessSeverity = 'blocking' | 'important' | 'optional';

export interface ReadinessCheck {
  key: string;
  passed: boolean;
  severity: ReadinessSeverity;
  /** i18n key explaining what copy cannot do without this field. */
  impact: string;
}

/** Whether a campaign has the context Generate needs. */
export interface CampaignReadiness {
  score: number;
  checks: ReadinessCheck[];
  /** Failed checks, most consequential first. */
  gaps: ReadinessCheck[];
  hasBlockingGap: boolean;
  coveredWorkflows: string[];
  /** Reviewed capabilities with no proof scoped to them. */
  capabilitiesWithoutProof: string[];
}

/** Evidence readiness, reported before any generation happens. */
export interface PreflightResult {
  admission: AdmissionDecision;
  capability: { name: string; fit: 'exact' | 'adjacent' | 'none' } | null;
  /** Workflows the signal implied that no reviewed capability covers. */
  uncoveredWorkflows: string[];
  proofFit: 'exact' | 'adjacent' | 'weak' | 'mismatched' | 'none';
  hasProof: boolean;
  signalResolved: boolean;
  allowedSequenceLength: number;
  /** Whether a blocking verdict would actually stop generation. */
  gateEnabled: boolean;
  willSuppress: boolean;
}

export type RegistryStatus = 'draft' | 'reviewed' | 'archived';

/**
 * A reviewed statement of what the product does. Only `reviewed` rows are used
 * at generation time, so drafts can be proposed without reaching a buyer.
 */
export interface Capability {
  id: string;
  tenantId: string;
  name: string;
  supportedUsers: string[];
  supportedSeniorities: string[];
  supportedWorkflows: string[];
  userAction: string | null;
  systemAction: string | null;
  output: string | null;
  notSupported: string[];
  approvedPhrases: string[];
  requiresLeadTimeDays: number | null;
  requiresProof: boolean;
  status: RegistryStatus;
  sourceContextVersion: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
}

/** One customer result, stored in parts so none of them can be silently altered. */
export interface ProofUnit {
  id: string;
  tenantId: string;
  actor: string;
  context: string | null;
  productAction: string;
  outcome: string;
  metricValue: number | null;
  /** Hedge from the source: 'almost 2x' is not 2x, and dropping it invents precision. */
  metricComparator: 'approximately' | 'almost' | 'at_least' | 'up_to' | 'more_than' | null;
  metricUnit: string | null;
  sourceType: 'tenant_supplied' | 'customer_approved' | 'public_source';
  sourceUrl: string | null;
  verified: boolean;
  allowedCapabilityIds: string[];
  comparableIndustries: string[];
  comparableCompanySizes: string[];
  prohibitedTransformations: string[];
  bestFit: string | null;
  neverUseFor: string[];
  status: RegistryStatus;
}

export type Sendability =
  | 'send'
  | 'send_timing_only'
  | 'role_level_only'
  | 'needs_research'
  | 'wrong_owner'
  | 'capability_mismatch'
  | 'insufficient_evidence';

export type EvidenceLevel = 'high' | 'medium' | 'low' | 'none';

export type RemediationType =
  | 'choose_signal'
  | 'add_recipient_title'
  | 'choose_recipient'
  | 'refresh_research'
  | 'add_proof'
  | 'role_level_email'
  | 'add_capability'
  | 'review_capabilities';

/** Gateway's evidence-admission verdict for a generation request. */
/**
 * Advisory notes about the evidence a generation rested on. Never blocking: the
 * copy is returned regardless, and these tell the seller what to check.
 */
/**
 * A reviewed description of a buyer: who they are and what goes wrong in their
 * week. `provenance` governs how strongly copy may state it — see
 * gateway/src/services/buyer-segment.service.ts.
 */
/**
 * A note a seller appended about an account. Not CRM data — the things that only
 * exist in someone's head after a conversation.
 */
export interface AccountNote {
  id: string;
  company: string;
  kind: 'fact' | 'reply' | 'case';
  note: string;
  createdAt: string;
}

export interface BuyerSegment {
  id: string;
  name: string;
  buyerFunction: string;
  seniority: 'ic' | 'manager' | 'director' | 'vp' | 'c_level';
  experience: 'new_in_seat' | 'established' | 'tenured' | 'any';
  moment: string | null;
  consequence: string | null;
  ownedMetric: string | null;
  currentWorkaround: string | null;
  theirWords: string[];
  neverCallIt: string[];
  urgentWhen: string | null;
  notAFitWhen: string[];
  triggerSignalTypes: string[];
  capabilityIds: string[];
  provenance: 'observed' | 'operator_experience' | 'hypothesis';
  evidenceNote: string | null;
  status: RegistryStatus;
}

/**
 * A concrete action the seller can take. Unlike a notice, which explains what
 * the copy rests on, guidance names something they can change — approve a draft
 * row, pick a stronger signal, add proof. Never a reason output was withheld.
 */
export interface EvidenceGuidance {
  code:
    /** No registry rows exist at all — the day-one state for every tenant. */
    | 'registry_empty'
    | 'approve_capability'
    | 'approve_segment'
    | 'approve_proof'
    | 'better_signal_available'
    | 'capability_skipped_lead_time'
    | 'capability_skipped_needs_proof'
    | 'proof_reused'
    | 'account_recently_contacted';
  detail?: string;
  count?: number;
}

export type EvidenceNotice =
  | 'capability_unmatched'
  | 'capability_adjacent'
  | 'proof_none'
  | 'proof_adjacent'
  | 'proof_omitted'
  | 'signal_unverified'
  | 'signal_generic'
  | 'signal_manual'
  | 'signal_no_consequence';

export interface AdmissionDecision {
  status: Sendability;
  evidenceLevel: EvidenceLevel;
  ownerFit: 'owner' | 'adjacent' | 'mismatch' | 'unknown';
  /** True when the status would suppress generation if the gate is enabled. */
  blocking: boolean;
  reasonCode: string;
  missingContext: string[];
  remediation: RemediationType[];
}

export interface ResearchResult {
  company: string;
  signals: Signal[];
  companyOverview: string;
  outreachAngle: string;
  asOf?: string;
  // Sent beside `data` by the gateway and merged in by the caller; also replayed
  // from a persisted run when history or a deep link reopens one.
  prospectProfile?: ProspectProfile | null;
}

// Public professional facts resolved from a LinkedIn URL through a licensed data
// provider (Apollo). Provider data, not web sources: shown as context, never with
// the Verified badge that marks a sourced signal.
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

export interface ResearchRun {
  id: string;
  tenantId: string;
  userId: string;
  targetCompany: string;
  prospectUrl: string | null;
  prospectName: string | null;
  overview: string | null;
  outreachAngle: string | null;
  signals: Signal[];
  sources: SignalSource[];
  campaignId: string | null;
  model: string | null;
  asOf: string | null;
  prospectProfile: ProspectProfile | null;
  createdAt: string;
}

export interface ResearchRunGroup {
  company: string;
  runCount: number;
  latest: ResearchRun;
}

export interface TranscriptTurn {
  role: 'rep' | 'prospect';
  content: string;
  timestamp?: number;
}

export interface CoachingPillar {
  score: number;
  feedback: string;
}

// Only overallScore and pillars are guaranteed by the gateway's coach output
// validation; everything else is model-provided and must be guarded at render.
export interface CoachingReport {
  grade?: string;
  overallScore: number;
  summary?: string;
  pillars: Record<string, CoachingPillar>;
  talkRatio?: number;
  bestMoment?: { quote: string; why: string };
  worstMoment?: { quote: string; why: string };
  topImprovements?: string[];
  nextDrill?: { name: string; description: string };
}

export interface CampaignIcp {
  industries: string[];
  companySizes: string[];
  titles: string[];
  geographies: string[];
  other: string | null;
}

export interface CampaignContext {
  productName: string | null;
  productDescription: string | null;
  productCapabilities: string[];
  painPoints: string[];
  averageContractValue: string | null;
  dealCycleLength: string | null;
  icp: CampaignIcp;
  bestPractices: string | null;
  commonObjections: string[];
  competitiveLandscape: string | null;
  toneStyle: string | null;
  userNotes: string | null;
}

export type CampaignOutcome = 'successful' | 'failed';

export type CampaignQuestionKind = 'single' | 'multi';

export interface CampaignQuestion {
  field: string;
  kind: CampaignQuestionKind;
  choices: string[];
  allowCustom: boolean;
}

export interface Campaign {
  id: string;
  tenantId: string;
  userId: string;
  name: string;
  status: CampaignStatus;
  goal: string | null;
  context: CampaignContext;
  chatHistory: { role: 'user' | 'assistant'; content: string }[];
  summary: string | null;
  confirmedAt: string | null;
  outcome: CampaignOutcome | null;
  closeComment: string | null;
  closedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CampaignResearchEntry {
  id: string;
  campaignId: string;
  targetCompany: string;
  prospectUrl: string | null;
  overview: string | null;
  signals: Signal[];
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
  framework: EmailFramework | null;
  content: string;
  createdAt: string;
}

// --- Apollo.io integration ---
export interface ApolloLeadCandidate {
  apolloPersonId: string | null;
  fullName: string | null;
  title: string | null;
  company: string | null;
  companyDomain: string | null;
  linkedinUrl: string | null;
  location: string | null;
}

export interface CampaignLead extends ApolloLeadCandidate {
  id: string;
  campaignId: string;
  researchRunId: string | null;
  createdAt: string;
}

export interface ApolloSearchResult {
  leads: ApolloLeadCandidate[];
  page: number;
  perPage: number;
  totalEntries: number;
  totalPages: number;
}

export type SequenceEmailType = 'Problem Email' | 'Bubble Up' | 'Make It Real' | 'Second Problem' | 'Breakup';

export interface SequenceEmail {
  email: number;
  sendDay: number;
  type: SequenceEmailType;
  subject: string;
  body: string;
}

/**
 * One stored email inside a generation. Looser than SequenceEmail because a
 * single-email draft has no send day and no touch type.
 */
export interface GeneratedEmailContent {
  position: number;
  sendDay?: number;
  type?: string;
  subject?: string;
  body: string;
}

/** A saved generation, as returned by /ai/generated-emails. */
export interface GeneratedEmailRecord {
  id: string;
  feature: 'generate' | 'sequences';
  framework: string | null;
  language: string;
  prospectName: string | null;
  prospectTitle: string | null;
  prospectCompany: string | null;
  prospectEmail: string | null;
  emails: GeneratedEmailContent[];
  alternatives: GeneratedEmailContent[];
  model: string | null;
  admissionStatus: string | null;
  evidenceLevel: string | null;
  /** Null until someone votes. */
  liked: boolean | null;
  likedAt: string | null;
  correctedEmails: GeneratedEmailContent[] | null;
  correctedAt: string | null;
  feedbackReason: string | null;
  campaignId: string | null;
  researchRunId: string | null;
  signalId: string | null;
  messageBriefId: string | null;
  regeneratedFromId: string | null;
  createdAt: string;
}

export interface CallReport {
  id: string;
  tenantId: string;
  userId: string;
  campaignId?: string | null;
  campaign?: { id: string; name: string } | null;
  callType: CallType;
  language: string;
  transcript: TranscriptTurn[];
  warmthFinal: number;
  grade: string;
  report: CoachingReport;
  createdAt: string;
}
