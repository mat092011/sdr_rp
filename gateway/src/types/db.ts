import type { ColumnType, Generated } from 'kysely';
import type {
  CampaignResearchEntry,
  CampaignStatus,
  EventType,
  FeatureType,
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

export type UserLanguage = 'de' | 'en' | 'ru' | 'uk';
export type CampaignOutcome = 'failed' | 'successful';
export type ProblemReportCategory = 'ai_behavior' | 'language' | 'technical' | 'visual';
// Must stay in sync with the provider CHECK in db/migrations/0004_cartesia_provider_credentials.sql
// and with AiProviderId in services/ai/contracts.ts.
export type AiCredentialProvider = 'openai' | 'openai-compatible' | 'cartesia';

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
  active_users: Generated<number>;
}

export interface TrainPromptTable {
  id: Generated<string>;
  tenant_id: NullableColumn<string>;
  prompt_key: string;
  prompt_text: string;
  updated_at: GeneratedTimestamp;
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

export interface TenantPromptDefaultTable {
  id: Generated<string>;
  tenant_id: string;
  prompt_key: string;
  prompt_text: string;
  updated_at: GeneratedTimestamp;
}

export interface AiPromptTable {
  id: Generated<string>;
  category: string;
  prompt_key: string;
  prompt_text: string;
  description: NullableColumn<string>;
  updated_at: GeneratedTimestamp;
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

export interface DB {
  auth_account: AuthAccountTable;
  auth_session: AuthSessionTable;
  auth_user: AuthUserTable;
  auth_verification: AuthVerificationTable;
  ai_prompts: AiPromptTable;
  call_reports: CallReportTable;
  call_sessions: CallSessionTable;
  campaign_emails: CampaignEmailTable;
  campaign_leads: CampaignLeadTable;
  campaign_research: CampaignResearchTable;
  campaigns: CampaignTable;
  problem_reports: ProblemReportTable;
  research_runs: ResearchRunTable;
  tenant_ai_keys: TenantAiKeyTable;
  tenant_ai_provider_credentials: TenantAiProviderCredentialTable;
  tenant_prompt_defaults: TenantPromptDefaultTable;
  tenants: TenantTable;
  train_prompts: TrainPromptTable;
  usage_daily: UsageDailyTable;
  usage_events: UsageEventTable;
  users: UserTable;
}
