import type { ColumnType, Generated } from 'kysely';
import type {
  CampaignResearchEntry,
  CampaignStatus,
  EventType,
  ExperimentArms,
  FeatureType,
  GeneratedEmailContent,
  ProspectOrganization,
  ProspectPerson,
  ProspectProfile,
  TenantPlan,
  TenantSettings,
  UsageEventMetadata,
  UserRole,
} from './index.js';

export type JsonPrimitive = boolean | number | string | null;
export type JsonValue = JsonPrimitive | JsonObject | JsonArray;

export interface JsonObject {
  [key: string]: JsonValue;
}

export type JsonArray = JsonValue[];

type NullableColumn<T> = ColumnType<T | null, T | null | undefined, T | null>;
type NullableJsonColumn<T> = ColumnType<T | null, T | null | undefined, T | null>;
type NullableTimestamp = ColumnType<
  Date | null,
  Date | string | null | undefined,
  Date | string | null
>;
type GeneratedTimestamp = Generated<Date>;
type GeneratedNumeric = ColumnType<
  string,
  string | number | undefined,
  string | number
>;
type GeneratedBigInteger = ColumnType<
  string,
  string | number | bigint | undefined,
  string | number | bigint
>;
// A nullable `numeric` still reads back as a string — coerce with Number() at
// the mapping layer, as mapProof and summarizeFeedback do.
type NullableNumeric = ColumnType<
  string | null,
  string | number | null | undefined,
  string | number | null
>;
// Postgres `text[]` needs no json() wrapper: node-postgres handles arrays
// natively. Only jsonb columns do.
type GeneratedTextArray = ColumnType<string[], string[] | undefined, string[]>;

export type UserLanguage = 'de' | 'en' | 'ru' | 'uk';
export type CampaignOutcome = 'failed' | 'successful';
export type ProblemReportCategory = 'ai_behavior' | 'language' | 'technical' | 'visual';
// Must stay in sync with the CHECKs in db/migrations/0020_lead_applications.sql.
export type LeadTeamSize = '1-10' | '11-50' | '51-200' | '200+';
export type LeadStatus = 'contacted' | 'lost' | 'new' | 'qualified' | 'won';
// Must stay in sync with the CHECKs in db/migrations/0024_demo_funnel.sql.
export type DemoJobRole = 'ae' | 'founder' | 'head_of_sales' | 'other' | 'sales_manager' | 'sdr';
export type DemoSignupStatus =
  | 'activated'
  | 'blocked'
  | 'converted'
  | 'exhausted'
  | 'existing_user'
  | 'pending';
// Must stay in sync with the provider CHECK in db/migrations/0018_train_text_credentials.sql (which
// supersedes 0004's) and with AiProviderId in services/ai/contracts.ts.
export type AiCredentialProvider = 'openai' | 'openai-compatible' | 'openai-compatible-train' | 'cartesia' | 'deepgram';
export type RegistryStatus = 'archived' | 'draft' | 'reviewed';
export type ProofSourceType = 'customer_approved' | 'public_source' | 'tenant_supplied';
export type GenerationFeature = 'generate' | 'sequences';
// `liked` / `disliked` are what the UI records now; `accepted` / `discarded`
// are the retired pair, kept because their rows are still valid history.
export type FeedbackAction =
  | 'accepted'
  | 'alternative_selected'
  | 'copied'
  | 'discarded'
  | 'disliked'
  | 'edited'
  | 'liked'
  | 'regenerated'
  | 'sent';

export interface TenantTable {
  id: Generated<string>;
  name: string;
  slug: string;
  plan: Generated<TenantPlan>;
  is_active: Generated<boolean>;
  demo_expires_at: NullableTimestamp;
  max_users: Generated<number>;
  settings: Generated<TenantSettings>;
  created_at: GeneratedTimestamp;
  about: Generated<string | null>;
}

export interface UserTable {
  id: string;
  tenant_id: NullableColumn<string>;
  email: string;
  full_name: NullableColumn<string>;
  role: Generated<UserRole>;
  is_active: Generated<boolean>;
  last_seen_at: NullableTimestamp;
  created_at: GeneratedTimestamp;
  about_me: Generated<string | null>;
  language: Generated<UserLanguage>;
  // The company this rep sells for, not the workspace label on `tenants.name`. See migration 0021.
  company_name: Generated<string | null>;
}

export interface TenantAiKeyTable {
  id: Generated<string>;
  tenant_id: string;
  openai_key_enc: NullableColumn<string>;
  updated_at: GeneratedTimestamp;
  apollo_key_enc: NullableColumn<string>;
  chat_base_url: NullableColumn<string>;
  chat_api_key_enc: NullableColumn<string>;
}

export interface UsageEventTable {
  id: Generated<string>;
  tenant_id: string;
  user_id: string;
  event_type: EventType;
  feature: FeatureType;
  tokens_in: Generated<number>;
  tokens_out: Generated<number>;
  ai_provider: NullableColumn<string>;
  ai_model: NullableColumn<string>;
  // USD the provider charged. NULL means "not reported" (OpenAI direct, Cartesia, mock), never zero.
  cost_usd: NullableNumeric;
  metadata: Generated<UsageEventMetadata>;
  created_at: GeneratedTimestamp;
}

export interface UsageDailyTable {
  tenant_id: string;
  date: string;
  emails_generated: Generated<number>;
  signals_researched: Generated<number>;
  calls_completed: Generated<number>;
  tokens_in: GeneratedBigInteger;
  tokens_out: GeneratedBigInteger;
  cost_usd: GeneratedNumeric;
  active_users: Generated<number>;
}

/**
 * Per-user daily activity (migration 0023) — the dashboard's source.
 *
 * A second table rather than a `user_id` column on `usage_daily`: that column would change
 * usage_daily's primary key, and every tenant-level reader (demo quota, /usage/summary,
 * /admin/usage) would start seeing one row per user where it expects one per tenant.
 *
 * Recomputed from `usage_events` rather than incremented, so the rollup is idempotent — see
 * `rollup_usage_daily_user()`.
 */
export interface UsageDailyUserTable {
  tenant_id: string;
  user_id: string;
  date: string;
  calls_completed: Generated<number>;
  emails_generated: Generated<number>;
  signals_researched: Generated<number>;
}

export interface CampaignTable {
  id: Generated<string>;
  tenant_id: string;
  user_id: string;
  name: Generated<string>;
  status: Generated<CampaignStatus>;
  goal: NullableColumn<string>;
  context: Generated<JsonObject>;
  chat_history: Generated<JsonArray>;
  summary: NullableColumn<string>;
  confirmed_at: NullableTimestamp;
  created_at: GeneratedTimestamp;
  updated_at: GeneratedTimestamp;
  outcome: NullableColumn<CampaignOutcome>;
  close_comment: NullableColumn<string>;
  closed_at: NullableTimestamp;
}

export interface ResearchRunTable {
  id: Generated<string>;
  tenant_id: string;
  user_id: string;
  target_company: string;
  prospect_url: NullableColumn<string>;
  prospect_name: NullableColumn<string>;
  overview: NullableColumn<string>;
  outreach_angle: NullableColumn<string>;
  signals: Generated<CampaignResearchEntry['signals']>;
  sources: Generated<JsonArray>;
  campaign_id: NullableColumn<string>;
  model: NullableColumn<string>;
  created_at: GeneratedTimestamp;
  as_of: NullableColumn<string>;
  company_key: ColumnType<string, never, never>;
  // Snapshot of the provider profile fed to the model, so a cached replay renders
  // the same card without spending another Apollo credit.
  prospect_profile: NullableJsonColumn<ProspectProfile>;
}

export interface ProspectProfileTable {
  id: Generated<string>;
  tenant_id: string;
  linkedin_url: string;
  kind: 'person' | 'company';
  provider: Generated<string>;
  person: NullableJsonColumn<ProspectPerson>;
  organization: NullableJsonColumn<ProspectOrganization>;
  fetched_at: GeneratedTimestamp;
}

export interface CampaignResearchTable {
  id: Generated<string>;
  tenant_id: string;
  campaign_id: string;
  target_company: string;
  prospect_url: NullableColumn<string>;
  overview: NullableColumn<string>;
  signals: Generated<CampaignResearchEntry['signals']>;
  is_primary: Generated<boolean>;
  created_at: GeneratedTimestamp;
  research_run_id: NullableColumn<string>;
}

export interface CampaignEmailTable {
  id: Generated<string>;
  tenant_id: string;
  campaign_id: string;
  prospect_name: NullableColumn<string>;
  prospect_title: NullableColumn<string>;
  prospect_company: NullableColumn<string>;
  framework: NullableColumn<string>;
  content: string;
  created_at: GeneratedTimestamp;
  message_brief_id: NullableColumn<string>;
}

export interface CallReportTable {
  id: Generated<string>;
  tenant_id: string;
  user_id: string;
  call_type: string;
  language: Generated<string>;
  transcript: Generated<JsonArray>;
  warmth_final: GeneratedNumeric;
  grade: NullableColumn<string>;
  report: NullableJsonColumn<JsonValue>;
  created_at: GeneratedTimestamp;
  campaign_id: NullableColumn<string>;
}

// The TTS engine pinned on a call at start (Phase E). Must stay in sync with the CHECK in
// db/migrations/0005_call_session_hd_channels.sql. NULL on rows written before Phase E — readers fall
// back to the globally configured AI_TTS_PROVIDER.
export type PinnedTtsEngine = 'cartesia' | 'openai';

export interface CallSessionTable {
  id: Generated<string>;
  tenant_id: string;
  user_id: string;
  campaign_id: NullableColumn<string>;
  call_type: string;
  language: Generated<string>;
  difficulty: Generated<number>;
  persona: Generated<JsonObject>;
  transcript: Generated<JsonArray>;
  warmth_score: GeneratedNumeric;
  turn_index: Generated<number>;
  status: Generated<string>;
  started_at: GeneratedTimestamp;
  updated_at: GeneratedTimestamp;
  tts_engine: NullableColumn<PinnedTtsEngine>;
  last_seen_at: GeneratedTimestamp;
  // E15 — the A/B arms pinned at call start (migration 0027). NULL = written before E15 or by the
  // legacy PUT upsert; readers treat it as "unknown" and stamp nothing.
  experiment_arms: NullableJsonColumn<ExperimentArms>;
}

export interface ProblemReportTable {
  id: Generated<string>;
  tenant_id: string;
  user_id: string;
  category: ProblemReportCategory;
  description: string;
  screenshot_path: NullableColumn<string>;
  page_url: NullableColumn<string>;
  metadata: NullableJsonColumn<JsonObject>;
  created_at: GeneratedTimestamp;
}

export interface LeadApplicationTable {
  id: Generated<string>;
  full_name: string;
  email: string;
  company: string;
  team_size: LeadTeamSize;
  phone: NullableColumn<string>;
  message: string;
  locale: NullableColumn<string>;
  page_url: NullableColumn<string>;
  source_ip: NullableColumn<string>;
  status: Generated<LeadStatus>;
  created_at: GeneratedTimestamp;
  // Set only when the request came from the in-app demo quota modal (0024).
  demo_signup_id: NullableColumn<string>;
}

// Self-serve demo funnel (db/migrations/0024_demo_funnel.sql). Neither table is
// tenant-scoped: demo_signups is written before an account exists, and
// demo_user_quota is keyed on the user the super-admin granted it to.

export interface DemoSignupTable {
  id: Generated<string>;
  email: string;
  full_name: string;
  job_role: DemoJobRole;
  company: string;
  country: string;
  consent_at: ColumnType<Date, Date | string, Date | string>;
  consent_version: string;
  locale: NullableColumn<UserLanguage>;
  referrer: NullableColumn<string>;
  utm_source: NullableColumn<string>;
  utm_medium: NullableColumn<string>;
  utm_campaign: NullableColumn<string>;
  utm_term: NullableColumn<string>;
  utm_content: NullableColumn<string>;
  landing_path: NullableColumn<string>;
  source_ip: NullableColumn<string>;
  user_id: NullableColumn<string>;
  verified_at: NullableTimestamp;
  status: Generated<DemoSignupStatus>;
  created_at: GeneratedTimestamp;
}

export interface DemoUserQuotaTable {
  user_id: string;
  // Null means "no override" — the tenant default applies. Not zero.
  calls_granted: NullableColumn<number>;
  emails_granted: NullableColumn<number>;
  researches_granted: NullableColumn<number>;
  tokens_granted: NullableColumn<number>;
  notes: NullableColumn<string>;
  granted_by: NullableColumn<string>;
  updated_at: GeneratedTimestamp;
}

export interface CampaignLeadTable {
  id: Generated<string>;
  tenant_id: string;
  campaign_id: string;
  apollo_person_id: NullableColumn<string>;
  full_name: NullableColumn<string>;
  title: NullableColumn<string>;
  company: NullableColumn<string>;
  company_domain: NullableColumn<string>;
  linkedin_url: NullableColumn<string>;
  location: NullableColumn<string>;
  raw: Generated<JsonObject>;
  research_run_id: NullableColumn<string>;
  created_at: GeneratedTimestamp;
}

export interface TenantAiProviderCredentialTable {
  id: Generated<string>;
  tenant_id: string;
  provider: AiCredentialProvider;
  api_key_enc: string;
  base_url: NullableColumn<string>;
  created_at: GeneratedTimestamp;
  updated_at: GeneratedTimestamp;
}

// Better Auth owns these four (db/migrations/0002_better_auth.sql). Better Auth uses
// its own internal Kysely instance; they are declared here only so gateway code can
// read them — hence camelCase column names, which are Better Auth's convention.
export interface AuthUserTable {
  id: Generated<string>;
  name: string;
  email: string;
  emailVerified: Generated<boolean>;
  image: NullableColumn<string>;
  createdAt: GeneratedTimestamp;
  updatedAt: GeneratedTimestamp;
}

export interface AuthSessionTable {
  id: Generated<string>;
  expiresAt: ColumnType<Date, Date | string, Date | string>;
  token: string;
  createdAt: GeneratedTimestamp;
  updatedAt: ColumnType<Date, Date | string, Date | string>;
  ipAddress: NullableColumn<string>;
  userAgent: NullableColumn<string>;
  userId: string;
}

export interface AuthAccountTable {
  id: Generated<string>;
  accountId: string;
  providerId: string;
  userId: string;
  accessToken: NullableColumn<string>;
  refreshToken: NullableColumn<string>;
  idToken: NullableColumn<string>;
  accessTokenExpiresAt: NullableTimestamp;
  refreshTokenExpiresAt: NullableTimestamp;
  scope: NullableColumn<string>;
  password: NullableColumn<string>;
  createdAt: GeneratedTimestamp;
  updatedAt: ColumnType<Date, Date | string, Date | string>;
}

export interface AuthVerificationTable {
  id: Generated<string>;
  identifier: string;
  value: string;
  expiresAt: ColumnType<Date, Date | string, Date | string>;
  createdAt: GeneratedTimestamp;
  updatedAt: GeneratedTimestamp;
}

// Generate quality (db/migrations/0006, 0008, 0009). None of these carry RLS,
// so every query against them must supply its own tenant_id predicate.

export interface TenantCapabilityTable {
  id: Generated<string>;
  tenant_id: string;
  name: string;
  supported_users: GeneratedTextArray;
  supported_seniorities: GeneratedTextArray;
  supported_workflows: GeneratedTextArray;
  user_action: NullableColumn<string>;
  system_action: NullableColumn<string>;
  output: NullableColumn<string>;
  not_supported: GeneratedTextArray;
  requires_lead_time_days: NullableColumn<number>;
  requires_proof: Generated<boolean>;
  approved_phrases: GeneratedTextArray;
  status: Generated<RegistryStatus>;
  source_context_version: NullableColumn<string>;
  reviewed_by: NullableColumn<string>;
  reviewed_at: NullableTimestamp;
  created_at: GeneratedTimestamp;
  updated_at: GeneratedTimestamp;
}

export type AccountNoteKind = 'fact' | 'reply' | 'case';

export interface AccountNoteTable {
  id: Generated<string>;
  tenant_id: string;
  company: string;
  company_key: string;
  kind: Generated<AccountNoteKind>;
  note: string;
  created_by: NullableColumn<string>;
  created_at: GeneratedTimestamp;
}

export interface BuyerSegmentTable {
  id: Generated<string>;
  tenant_id: string;
  name: string;
  buyer_function: string;
  seniority: string;
  experience: Generated<string>;
  moment: NullableColumn<string>;
  consequence: NullableColumn<string>;
  owned_metric: NullableColumn<string>;
  current_workaround: NullableColumn<string>;
  their_words: GeneratedTextArray;
  never_call_it: GeneratedTextArray;
  urgent_when: NullableColumn<string>;
  not_a_fit_when: GeneratedTextArray;
  trigger_signal_types: GeneratedTextArray;
  capability_ids: GeneratedTextArray;
  provenance: Generated<string>;
  evidence_note: NullableColumn<string>;
  status: Generated<RegistryStatus>;
  reviewed_by: NullableColumn<string>;
  reviewed_at: NullableTimestamp;
  created_at: GeneratedTimestamp;
  updated_at: GeneratedTimestamp;
}

export interface ProofUnitTable {
  id: Generated<string>;
  tenant_id: string;
  actor: string;
  context: NullableColumn<string>;
  product_action: string;
  outcome: string;
  metric_value: NullableNumeric;
  metric_comparator: NullableColumn<string>;
  metric_unit: NullableColumn<string>;
  source_type: Generated<ProofSourceType>;
  source_url: NullableColumn<string>;
  verified: Generated<boolean>;
  allowed_capability_ids: ColumnType<string[], string[] | undefined, string[]>;
  comparable_industries: GeneratedTextArray;
  comparable_company_sizes: GeneratedTextArray;
  prohibited_transformations: GeneratedTextArray;
  best_fit: NullableColumn<string>;
  never_use_for: GeneratedTextArray;
  status: Generated<RegistryStatus>;
  created_at: GeneratedTimestamp;
  updated_at: GeneratedTimestamp;
}

export interface GenerationFeedbackTable {
  id: Generated<string>;
  tenant_id: string;
  user_id: string;
  campaign_id: NullableColumn<string>;
  research_run_id: NullableColumn<string>;
  signal_id: NullableColumn<string>;
  capability_id: NullableColumn<string>;
  proof_id: NullableColumn<string>;
  feature: GenerationFeature;
  framework: NullableColumn<string>;
  admission_status: NullableColumn<string>;
  evidence_level: NullableColumn<string>;
  action: FeedbackAction;
  edit_ratio: NullableNumeric;
  reason: NullableColumn<string>;
  message_brief_id: NullableColumn<string>;
  /** 1-based; 0 or null means the primary draft was kept. */
  variant_index: NullableColumn<number>;
  /** The copy this event is about. Null on rows predating generated_emails. */
  generated_email_id: NullableColumn<string>;
  /** A superadmin's rewrite, as submitted. */
  corrected_text: NullableColumn<string>;
  created_at: GeneratedTimestamp;
}

export interface GeneratedEmailTable {
  id: Generated<string>;
  tenant_id: string;
  user_id: string;
  message_brief_id: NullableColumn<string>;
  campaign_id: NullableColumn<string>;
  research_run_id: NullableColumn<string>;
  signal_id: NullableColumn<string>;
  feature: GenerationFeature;
  framework: NullableColumn<string>;
  language: Generated<string>;
  prospect_name: NullableColumn<string>;
  prospect_title: NullableColumn<string>;
  prospect_company: NullableColumn<string>;
  prospect_email: NullableColumn<string>;
  /** jsonb — every write needs json(); a bare array becomes a Postgres array literal. */
  emails: ColumnType<GeneratedEmailContent[], GeneratedEmailContent[], GeneratedEmailContent[]>;
  alternatives: Generated<GeneratedEmailContent[]>;
  model: NullableColumn<string>;
  prompt_key: NullableColumn<string>;
  admission_status: NullableColumn<string>;
  evidence_level: NullableColumn<string>;
  /** Null until someone votes. */
  liked: NullableColumn<boolean>;
  liked_at: NullableTimestamp;
  corrected_emails: NullableJsonColumn<GeneratedEmailContent[]>;
  corrected_by: NullableColumn<string>;
  corrected_at: NullableTimestamp;
  feedback_reason: NullableColumn<string>;
  regenerated_from_id: NullableColumn<string>;
  created_at: GeneratedTimestamp;
}

export interface MessageBriefTable {
  id: Generated<string>;
  tenant_id: string;
  user_id: string;
  campaign_id: NullableColumn<string>;
  research_run_id: NullableColumn<string>;
  signal_id: NullableColumn<string>;
  capability_id: NullableColumn<string>;
  proof_id: NullableColumn<string>;
  feature: GenerationFeature;
  framework: NullableColumn<string>;
  admission_status: string;
  evidence_level: NullableColumn<string>;
  owner_fit: NullableColumn<string>;
  capability_fit: NullableColumn<string>;
  proof_fit: NullableColumn<string>;
  allowed_sequence_length: NullableColumn<number>;
  context_text: string;
  prospect_company: NullableColumn<string>;
  prospect_company_key: NullableColumn<string>;
  prospect_title: NullableColumn<string>;
  prompt_key: NullableColumn<string>;
  model: NullableColumn<string>;
  created_at: GeneratedTimestamp;
}

export interface DB {
  auth_account: AuthAccountTable;
  auth_session: AuthSessionTable;
  auth_user: AuthUserTable;
  auth_verification: AuthVerificationTable;
  call_reports: CallReportTable;
  call_sessions: CallSessionTable;
  campaign_emails: CampaignEmailTable;
  campaign_leads: CampaignLeadTable;
  campaign_research: CampaignResearchTable;
  account_notes: AccountNoteTable;
  buyer_segments: BuyerSegmentTable;
  campaigns: CampaignTable;
  demo_signups: DemoSignupTable;
  demo_user_quota: DemoUserQuotaTable;
  generated_emails: GeneratedEmailTable;
  generation_feedback: GenerationFeedbackTable;
  lead_applications: LeadApplicationTable;
  message_briefs: MessageBriefTable;
  problem_reports: ProblemReportTable;
  proof_units: ProofUnitTable;
  prospect_profiles: ProspectProfileTable;
  research_runs: ResearchRunTable;
  tenant_ai_keys: TenantAiKeyTable;
  tenant_ai_provider_credentials: TenantAiProviderCredentialTable;
  tenant_capabilities: TenantCapabilityTable;
  tenants: TenantTable;
  usage_daily: UsageDailyTable;
  usage_daily_user: UsageDailyUserTable;
  usage_events: UsageEventTable;
  users: UserTable;
}
