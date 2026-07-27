// Phase 2: live-call cue engine.
//
// Given the recent transcript of an in-progress call + the account research
// context, produce 0–3 short, glanceable cues (objection/answer/question/proof/
// warning) for the seller. The system prompt lives in ai_prompts
// (teleprompter_system, superadmin-editable); this builds the user turn and
// validates/caps the model output.

import { aiApi } from './ai/ai-api.service.js';
import { getAiPrompts } from './ai-prompts.service.js';
import { logger } from '../lib/logger.js';
import type { Cue, CueContext, CueKind, TranscriptSegment } from '../types/index.js';

const CUE_KINDS: CueKind[] = ['objection', 'answer', 'question', 'proof', 'warning'];
const MAX_CUES = 3;
// Only the last few turns matter for a real-time cue; keeps latency + tokens low.
const RECENT_TURNS = 6;

/** Build the user message: research context + the most recent transcript turns. Pure. */
export function buildCueUserPrompt(context: CueContext, transcript: TranscriptSegment[]): string {
  const ctxLines = [
    context.company ? `Account: ${context.company}` : '',
    context.overview ? `Overview: ${context.overview}` : '',
    context.outreachAngle ? `Angle: ${context.outreachAngle}` : '',
    context.signals?.length
      ? `Signals:\n${context.signals.map((s) => `- ${s.summary}${s.relevance ? ` (${s.relevance})` : ''}`).join('\n')}`
      : '',
  ].filter(Boolean);

  const recent = transcript.slice(-RECENT_TURNS);
  const convo = recent.length
    ? recent.map((t) => `${t.speaker === 'rep' ? 'SELLER' : 'BUYER'}: ${t.text}`).join('\n')
    : '(call just started)';

  return `RESEARCH / CONTEXT:
${ctxLines.length ? ctxLines.join('\n') : '(no research on file)'}

RECENT TRANSCRIPT (most recent last):
${convo}

Return the cues JSON for the SELLER's next best move based on the BUYER's latest message.`;
}

function parseCues(content: string): Cue[] {
  let raw: unknown;
  try {
    raw = JSON.parse(content.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, ''));
  } catch {
    return [];
  }
  const arr = (raw as { cues?: unknown })?.cues;
  if (!Array.isArray(arr)) return [];
  const cues: Cue[] = [];
  for (const c of arr) {
    if (!c || typeof c !== 'object') continue;
    const kind = (c as { kind?: unknown }).kind;
    const text = (c as { text?: unknown }).text;
    if (typeof text !== 'string' || !text.trim()) continue;
    cues.push({
      kind: CUE_KINDS.includes(kind as CueKind) ? (kind as CueKind) : 'answer',
      text: text.trim().slice(0, 240),
    });
    if (cues.length >= MAX_CUES) break;
  }
  return cues;
}

/**
 * Generate cues for the current call state. Returns [] on any failure (a cue
 * miss must never break the live call). `now` stamps each cue.
 */
export async function generateCues(
  tenantId: string,
  context: CueContext,
  transcript: TranscriptSegment[],
  now: string,
): Promise<Cue[]> {
  try {
    const prompts = await getAiPrompts();
    const system = prompts.teleprompter_system ?? '';
    if (!system) return [];
    const res = await aiApi.generateText(
      tenantId,
      [
        { role: 'system', content: system },
        { role: 'user', content: buildCueUserPrompt(context, transcript) },
      ],
      { expectJson: true, temperature: 0.3, maxTokens: 400 },
    );
    return parseCues(res.content).map((c) => ({ ...c, at: now }));
  } catch (err) {
    logger.error({ err, tenantId }, 'generateCues failed');
    return [];
  }
}

export { parseCues as _parseCuesForTest };
