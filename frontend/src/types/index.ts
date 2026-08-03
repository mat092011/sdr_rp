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
  theme?: Record<string, string>;
  // How many of this tenant's calls may run on the HD (Cartesia) engine at once. Absent = the platform
  // default. Calls beyond the cap use the Standard engine — a quality boundary, not a spend one.
  hdAudio?: { concurrency?: number };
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

export interface SignalSource {
  title: string;
  url: string;
}

export interface Signal {
  type: string;
  strength: SignalStrength;
  summary: string;
  suggestedFramework: EmailFramework;
  relevance: string;
  sources?: SignalSource[];
  /** True when ≥1 source matched a real web-search citation (server-verified). */
  verified?: boolean;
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
