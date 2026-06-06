export type UserRole = 'owner' | 'admin' | 'user' | 'superadmin';
export type TenantPlan = 'demo' | 'starter' | 'pro' | 'enterprise';
export type AiProvider = 'openai' | 'gemini' | 'anthropic';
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
  tenantId: string;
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
  aiProvider: AiProvider;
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
  | 'campaign_chat';

export type FeatureType = 'generate' | 'sequences' | 'research' | 'train' | 'campaign';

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
