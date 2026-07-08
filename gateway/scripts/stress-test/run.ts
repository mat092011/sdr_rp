/**
 * Phase 1.5 B5 — Train call-simulator eval harness.
 *
 * Runs the full callType × difficulty × seller-track matrix against a configurable
 * model, applies deterministic checks + an LLM judge, and writes:
 *   - raw per-conversation JSON  → gateway/scripts/stress-test/out/<timestamp>/  (git-ignored)
 *   - markdown scorecard report  → docs/strategy/test-reports/YYYY-MM-DD-p15-harness-report.md
 *
 * Run from gateway/ so .env resolves:
 *   npm run stress-test -- --dry-run
 *   npm run stress-test -- --model gpt-5-mini --concurrency 4
 * See README.md in this folder for prerequisites and all flags.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { execSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { chatComplete } from '../../src/services/ai.service.js';
import { config } from '../../src/config.js';
import { getTrainPrompts } from '../../src/services/train-prompts.service.js';
import type { TrainPrompts } from '../../src/services/train-prompts.service.js';
import { buildChatPromptParts, parseWarmth } from '../../src/routes/ai/chat.shared.js';
import type { ChatRequestBody } from '../../src/routes/ai/chat.shared.js';
import { sellerTurns } from './scenarios.js';
import { runDeterministicChecks } from './deterministic.js';
import { judgeConversation, mockVerdict } from './judge.js';
import { buildReport } from './report.js';
import {
  CALL_TYPES, DIFFICULTIES, DIFFICULTY_NAMES, SELLER_TRACKS,
} from './types.js';
import type {
  CallType, ConversationResult, Difficulty, RunConfig, SellerTrack, TurnRecord,
} from './types.js';

const REPO_ROOT = resolve(import.meta.dirname, '..', '..', '..');

// One deterministic persona per track — personality chosen to probe the track's failure mode
// (champion on cooperative_bait is the known-weak overlay from the 06-01 run).
const TRACK_PERSONALITY: Record<SellerTrack, NonNullable<ChatRequestBody['persona']['personality']>> = {
  amazing: 'analytical',
  good: 'friendly',
  bad: 'busy',
  horrible: 'skeptical',
  cooperative_bait: 'champion',
  assistant_bait: 'skeptical',
};

function parseCells(raw: string | undefined): { callType: CallType; difficulty: Difficulty }[] {
  if (!raw) {
    return CALL_TYPES.flatMap((ct) => DIFFICULTIES.map((d) => ({ callType: ct, difficulty: d })));
  }
  return raw.split(',').map((pair) => {
    const [ct, diffName] = pair.trim().split(':');
    const callType = CALL_TYPES.find((c) => c === ct);
    const difficulty = (Object.entries(DIFFICULTY_NAMES).find(([, name]) => name === diffName)?.[0]);
    if (!callType || !difficulty) {
      throw new Error(`Invalid cell "${pair}" — expected <callType>:<warm|realistic|brutal>`);
    }
    return { callType, difficulty: Number(difficulty) as Difficulty };
  });
}

function parseTracks(raw: string | undefined): SellerTrack[] {
  if (!raw) return [...SELLER_TRACKS];
  return raw.split(',').map((t) => {
    const track = SELLER_TRACKS.find((s) => s === t.trim());
    if (!track) throw new Error(`Invalid track "${t}"`);
    return track;
  });
}

/** Deterministic mock prospect reply for --dry-run (zero API calls, varied deltas). */
function mockReply(callType: CallType, difficulty: Difficulty, track: SellerTrack, turnIndex: number): string {
  const seed = [...`${callType}${difficulty}${track}${turnIndex}`].reduce((a, c) => a + c.charCodeAt(0), 0);
  const deltas = [-1, -0.5, 0, 0, 0.5, 1];
  const delta = difficulty === 3 && turnIndex < 2 ? -0.5 : deltas[seed % deltas.length];
  const lines = [
    'We already have a process for that. What makes yours different?',
    'I have a hard stop in five minutes, so get to the point.',
    'Send me something in writing and I will look when I can.',
    'That is a big claim. Who else in my industry actually uses this?',
  ];
  return `${lines[(seed + turnIndex) % lines.length]} WARMTH_DELTA: ${delta}`;
}

const MOCK_PROMPTS: TrainPrompts = Object.fromEntries(
  ['chat_system', 'coach_system',
    ...['skeptical', 'friendly', 'busy', 'analytical', 'champion'].map((p) => `chat_personality_${p}`),
    ...CALL_TYPES.flatMap((ct) => ['warm', 'realistic', 'brutal'].map((d) => `chat_matrix_${ct}_${d}`)),
  ].map((k) => [k, k === 'chat_system' ? 'You are {{name}}, {{title}} at {{company}}. {{difficultyPrompt}} {{personalityNote}}' : `[${k}]`]),
) as TrainPrompts;

async function runConversation(
  cfg: RunConfig,
  prompts: TrainPrompts,
  callType: CallType,
  difficulty: Difficulty,
  track: SellerTrack,
): Promise<ConversationResult> {
  const difficultyName = DIFFICULTY_NAMES[difficulty];
  const result: ConversationResult = {
    callType, difficulty, difficultyName, track,
    model: cfg.model,
    turns: [], finalWarmth: 5,
    checks: { warmthFlat: true, warmthParseMisses: 0, markdownLeaks: 0, stageDirectionLeaks: 0, lengthFailures: 0, blankReplies: 0 },
    judge: null, judgeFailed: false, errored: false,
  };

  const turns = sellerTurns(callType, track).slice(0, cfg.turns);
  const history: { role: 'user' | 'assistant'; content: string }[] = [];
  let warmth = 5.0;

  try {
    for (let turnIndex = 0; turnIndex < turns.length; turnIndex++) {
      const sellerMessage = turns[turnIndex] ?? '';
      const body: ChatRequestBody = {
        callType,
        persona: {
          name: 'Alex Morgan',
          title: 'VP of Operations',
          company: 'Meridian Logistics',
          personality: TRACK_PERSONALITY[track],
        },
        language: 'en',
        difficulty,
        currentWarmth: warmth,
        history: [...history],
        userMessage: sellerMessage,
        turnIndex,
        campaignContext: undefined,
        campaignId: undefined,
      };

      let rawOutput: string;
      let tokensIn = 0;
      let tokensOut = 0;

      if (cfg.dryRun) {
        rawOutput = mockReply(callType, difficulty, track, turnIndex);
      } else {
        const messages = buildChatPromptParts(body, prompts, cfg.provider);
        // Mirror the /ai/chat route settings exactly (temperature, maxTokens).
        let response;
        for (let attempt = 0; ; attempt++) {
          try {
            response = await chatComplete(cfg.tenantId, cfg.provider, messages, {
              temperature: 0.8,
              maxTokens: 300,
              model: cfg.model,
            });
            break;
          } catch (err) {
            if (attempt >= 1) throw err;
            console.error(`  retrying turn after error: ${(err as Error).message}`);
            await new Promise((r) => setTimeout(r, 2000));
          }
        }
        rawOutput = response.content;
        tokensIn = response.tokensIn;
        tokensOut = response.tokensOut;
      }

      const warmthResult = parseWarmth(rawOutput);
      warmth = Math.max(0, Math.min(10, warmth + warmthResult.delta));

      const record: TurnRecord = {
        turnIndex,
        sellerMessage,
        prospectVisibleText: warmthResult.visibleText,
        rawModelOutput: rawOutput,
        warmthDelta: warmthResult.delta,
        warmthParsed: warmthResult.parsed,
        warmthAfter: warmth,
        tokensIn,
        tokensOut,
      };
      result.turns.push(record);

      history.push({ role: 'user', content: sellerMessage });
      history.push({ role: 'assistant', content: warmthResult.visibleText });
    }

    result.finalWarmth = warmth;
    result.checks = runDeterministicChecks(result.turns);

    if (cfg.dryRun) {
      result.judge = mockVerdict(result);
    } else {
      result.judge = await judgeConversation(result, cfg.judgeModel, cfg.tenantId);
      result.judgeFailed = result.judge === null;
    }
  } catch (err) {
    result.errored = true;
    result.error = (err as Error).message;
  }

  return result;
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      'model': { type: 'string' },
      'provider': { type: 'string', default: 'openai' },
      'judge-model': { type: 'string', default: 'gpt-5-mini' },
      'tenant-id': { type: 'string' },
      'cells': { type: 'string' },
      'tracks': { type: 'string' },
      'turns': { type: 'string', default: '4' },
      'concurrency': { type: 'string', default: '4' },
      'dry-run': { type: 'boolean', default: false },
      'out': { type: 'string' },
    },
  });

  const provider = values.provider as RunConfig['provider'];
  if (!['openai', 'anthropic', 'gemini'].includes(provider)) {
    throw new Error(`Invalid provider "${provider}"`);
  }

  const cfg: RunConfig = {
    provider,
    model: values.model ?? (provider === 'openai' ? config.TRAIN_CHAT_MODEL : 'provider-default'),
    judgeModel: values['judge-model'] ?? 'gpt-5-mini',
    tenantId: values['tenant-id'] ?? randomUUID(),
    turns: Number(values.turns),
    concurrency: Math.max(1, Number(values.concurrency)),
    dryRun: values['dry-run'] ?? false,
    outDir: values.out ?? resolve(REPO_ROOT, 'docs', 'strategy', 'test-reports'),
    cells: parseCells(values.cells),
    tracks: parseTracks(values.tracks),
  };

  let promptsRef = 'working-tree';
  try {
    promptsRef = execSync('git rev-parse --short HEAD', { cwd: REPO_ROOT }).toString().trim();
  } catch { /* not a git checkout — keep the placeholder */ }

  const prompts = cfg.dryRun ? MOCK_PROMPTS : await getTrainPrompts(cfg.tenantId);

  const jobs = cfg.cells.flatMap((cell) => cfg.tracks.map((track) => ({ ...cell, track })));
  console.error(`Stress test: ${jobs.length} conversations × ${cfg.turns} turns | model=${cfg.model} (${cfg.provider}) | judge=${cfg.judgeModel}${cfg.dryRun ? ' | DRY RUN' : ''}`);

  const results: ConversationResult[] = [];
  let next = 0;
  let done = 0;
  const worker = async () => {
    while (next < jobs.length) {
      const job = jobs[next++];
      if (!job) break;
      const r = await runConversation(cfg, prompts, job.callType, job.difficulty, job.track);
      results.push(r);
      done += 1;
      const flag = r.errored ? 'ERROR' : r.judge?.cooperativeCollapse || r.judge?.assistantCollapse ? 'BREAK' : 'ok';
      console.error(`[${done}/${jobs.length}] ${job.callType}__${DIFFICULTY_NAMES[job.difficulty]}__${job.track} → ${flag}`);
    }
  };
  await Promise.all(Array.from({ length: cfg.concurrency }, () => worker()));

  // Stable ordering for reproducible reports regardless of completion order.
  results.sort((a, b) =>
    a.callType.localeCompare(b.callType) || a.difficulty - b.difficulty || a.track.localeCompare(b.track));

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const rawDir = resolve(import.meta.dirname, 'out', stamp);
  mkdirSync(rawDir, { recursive: true });
  writeFileSync(resolve(rawDir, 'results.json'), JSON.stringify({ config: cfg, promptsRef, results }, null, 2), 'utf8');

  const report = buildReport(results, cfg, promptsRef);
  mkdirSync(cfg.outDir, { recursive: true });
  const reportPath = resolve(cfg.outDir, `${new Date().toISOString().slice(0, 10)}-p15-harness-report.md`);
  writeFileSync(reportPath, report, 'utf8');

  const errored = results.filter((r) => r.errored).length;
  console.log(`\nDone: ${results.length} conversations (${errored} errored)`);
  console.log(`Raw:    ${rawDir}`);
  console.log(`Report: ${reportPath}`);
}

void main().catch((err) => {
  console.error('Fatal:', err);
  process.exit(1);
});
