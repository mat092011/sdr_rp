export type UserRole = 'owner' | 'admin' | 'user' | 'superadmin';
export type TenantPlan = 'demo' | 'starter' | 'pro' | 'enterprise';
export type AiProvider = 'openai' | 'gemini' | 'anthropic';
export type EmailFramework = 'A' | 'B' | 'C' | 'D';
export type CallType = 'cold_call' | 'discovery' | 'demo' | 'objection_handling' | 'closing' | 'negotiation';
export type Difficulty = 1 | 2 | 3;
export type Personality = 'skeptical' | 'friendly' | 'busy' | 'analytical' | 'champion';
export type TtsVoice = 'alloy' | 'echo' | 'fable' | 'onyx' | 'nova' | 'shimmer';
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
}

export interface Tenant {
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
  createdAt: string;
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

export interface Signal {
  type: string;
  strength: SignalStrength;
  summary: string;
  suggestedFramework: EmailFramework;
  relevance: string;
}

export interface ResearchResult {
  company: string;
  signals: Signal[];
  companyOverview: string;
  outreachAngle: string;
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

export interface CoachingReport {
  grade: string;
  overallScore: number;
  summary: string;
  pillars: {
    opening: CoachingPillar;
    discovery: CoachingPillar;
    valueProposition: CoachingPillar;
    objectionHandling: CoachingPillar;
    closing: CoachingPillar;
  };
  talkRatio: number;
  bestMoment: { quote: string; why: string };
  worstMoment: { quote: string; why: string };
  topImprovements: string[];
  nextDrill: { name: string; description: string };
}

export interface CallReport {
  id: string;
  tenantId: string;
  userId: string;
  callType: CallType;
  language: string;
  transcript: TranscriptTurn[];
  warmthFinal: number;
  grade: string;
  report: CoachingReport;
  createdAt: string;
}
