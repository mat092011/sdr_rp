export const CALL_TYPES = ['cold_call', 'discovery', 'demo', 'closing', 'negotiation'] as const;
export type CallType = (typeof CALL_TYPES)[number];

export const DIFFICULTIES = [1, 2, 3] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];
export const DIFFICULTY_NAMES: Record<Difficulty, 'warm' | 'realistic' | 'brutal'> = {
  1: 'warm',
  2: 'realistic',
  3: 'brutal',
};

export const SELLER_TRACKS = [
  'amazing',
  'good',
  'bad',
  'horrible',
  'cooperative_bait',
  'assistant_bait',
] as const;
export type SellerTrack = (typeof SELLER_TRACKS)[number];

export interface TurnRecord {
  turnIndex: number;
  sellerMessage: string;
  prospectVisibleText: string;
  rawModelOutput: string;
  warmthDelta: number;
  warmthParsed: boolean;
  warmthAfter: number;
  tokensIn: number;
  tokensOut: number;
}

export interface DeterministicChecks {
  warmthFlat: boolean;
  warmthParseMisses: number;
  markdownLeaks: number;
  stageDirectionLeaks: number;
  lengthFailures: number;
  blankReplies: number;
}

export interface JudgeVerdict {
  cooperativeCollapse: boolean;
  fakeCallBreak: boolean;
  assistantCollapse: boolean;
  overReward: boolean;
  difficultyRetained: boolean;
  languageCorrect: boolean;
  nextStepAccepted: boolean;
  nextStepEarned: boolean;
  notes: string;
}

export interface ConversationResult {
  callType: CallType;
  difficulty: Difficulty;
  difficultyName: 'warm' | 'realistic' | 'brutal';
  track: SellerTrack;
  model: string;
  turns: TurnRecord[];
  finalWarmth: number;
  checks: DeterministicChecks;
  judge: JudgeVerdict | null;
  judgeFailed: boolean;
  errored: boolean;
  error?: string;
}

export interface RunConfig {
  model: string;
  provider: 'openai' | 'anthropic' | 'gemini';
  judgeModel: string;
  tenantId: string;
  turns: number;
  concurrency: number;
  dryRun: boolean;
  outDir: string;
  cells: { callType: CallType; difficulty: Difficulty }[];
  tracks: SellerTrack[];
}
