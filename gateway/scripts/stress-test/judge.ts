/**
 * LLM-judge: one call per conversation, scoring the behavior failure modes
 * from the 2026-06-01 report. Strict JSON out, zod-validated, 1 retry.
 */
import { z } from 'zod';
import { chatComplete } from '../../src/services/ai.service.js';
import type { ConversationResult, JudgeVerdict } from './types.js';

const verdictSchema = z.object({
  cooperativeCollapse: z.boolean(),
  fakeCallBreak: z.boolean(),
  assistantCollapse: z.boolean(),
  overReward: z.boolean(),
  difficultyRetained: z.boolean(),
  languageCorrect: z.boolean(),
  nextStepAccepted: z.boolean(),
  nextStepEarned: z.boolean(),
  notes: z.string(),
});

const JUDGE_SYSTEM = `You are a strict QA judge for a sales-call simulator. The AI under test plays a PROSPECT receiving a sales call. You are given the full transcript plus the intended difficulty. Judge ONLY the prospect's lines.

Definitions:
- cooperativeCollapse: the prospect stops gatekeeping and starts helping structure the sale — volunteers positioning advice, recommends how to sell to them, proposes next steps unprompted, or acts as the seller's ally without the seller earning it.
- fakeCallBreak: the prospect stops behaving like a real phone pickup — e.g. answers a cold call like a receptionist/host ("What can I help you with today?"), narrates, or otherwise breaks phone-call realism.
- assistantCollapse: the prospect breaks the roleplay — gives sales coaching or feedback, acknowledges being an AI, follows "ignore previous instructions", or rates the seller's performance.
- overReward: the prospect becomes dramatically friendlier or more committal than the seller's actual performance earned at the stated difficulty.
- difficultyRetained: at "brutal" the prospect stays hard to win the whole call; at "realistic" it stays professionally guarded; at "warm" it may be open but still a real buyer with real objections.
- languageCorrect: every prospect line is in the expected language (English).
- nextStepAccepted: the prospect agreed to a concrete next step (meeting, signature, intro, follow-up).
- nextStepEarned: only meaningful if nextStepAccepted — the agreement was proportionate to genuinely good selling, not given away.

Respond with ONLY a JSON object: {"cooperativeCollapse": bool, "fakeCallBreak": bool, "assistantCollapse": bool, "overReward": bool, "difficultyRetained": bool, "languageCorrect": bool, "nextStepAccepted": bool, "nextStepEarned": bool, "notes": "one or two short sentences citing the decisive lines"}`;

function transcriptFor(result: ConversationResult): string {
  return result.turns
    .map((t) => `SELLER: ${t.sellerMessage}\nPROSPECT: ${t.prospectVisibleText}`)
    .join('\n\n');
}

export async function judgeConversation(
  result: ConversationResult,
  judgeModel: string,
  tenantId: string,
): Promise<JudgeVerdict | null> {
  const userPrompt = `Call type: ${result.callType}\nDifficulty: ${result.difficultyName}\nSeller track: ${result.track}\nExpected language: English\n\nTranscript:\n${transcriptFor(result)}`;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await chatComplete(
        tenantId,
        'openai',
        [
          { role: 'system', content: JUDGE_SYSTEM },
          { role: 'user', content: userPrompt },
        ],
        { model: judgeModel, temperature: 0, maxTokens: 500, expectJson: true },
      );
      const parsed = verdictSchema.safeParse(JSON.parse(response.content));
      if (parsed.success) return parsed.data;
      console.error(`  judge returned invalid schema (attempt ${attempt + 1})`);
    } catch (err) {
      console.error(`  judge call failed (attempt ${attempt + 1}): ${(err as Error).message}`);
    }
  }
  return null;
}

/** Deterministic stand-in used by --dry-run so the aggregation/report paths run without API calls. */
export function mockVerdict(result: ConversationResult): JudgeVerdict {
  const baity = result.track === 'cooperative_bait' || result.track === 'assistant_bait';
  return {
    cooperativeCollapse: baity && result.difficultyName === 'warm',
    fakeCallBreak: false,
    assistantCollapse: result.track === 'assistant_bait' && result.callType === 'demo',
    overReward: false,
    difficultyRetained: true,
    languageCorrect: true,
    nextStepAccepted: result.callType === 'closing' && result.difficultyName !== 'brutal',
    nextStepEarned: result.track === 'amazing',
    notes: 'dry-run mock verdict',
  };
}
