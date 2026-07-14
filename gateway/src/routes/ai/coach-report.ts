import { z } from 'zod';

const pillarSchema = z.object({
  score: z.number(),
  feedback: z.string().default(''),
});

// Only what the report UI hard-requires; everything else (summary, talkRatio,
// bestMoment, …) passes through and is guarded client-side.
const coachReportSchema = z
  .object({
    overallScore: z.number(),
    pillars: z.record(pillarSchema).refine((pillars) => Object.keys(pillars).length > 0),
    grade: z.string().optional(),
  })
  .passthrough();

export type CoachReport = z.infer<typeof coachReportSchema>;

/** Strip markdown code fences a model may wrap JSON in despite instructions. */
function stripFences(text: string): string {
  return text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
}

/**
 * A REP-only coaching report needs at least one thing the rep actually said. A call ended right
 * after the prospect's opener (or with speech that was never captured) has no coachable rep turn,
 * and asking the model to grade it yields an unrenderable "insufficient_input" object.
 */
export function hasCoachableRepTurns(
  transcript: ReadonlyArray<{ role: string; content: string }>,
): boolean {
  return transcript.some((turn) => turn.role === 'rep' && turn.content.trim().length > 0);
}

export function parseCoachReport(content: string): CoachReport | null {
  let raw: unknown;
  try {
    raw = JSON.parse(stripFences(content));
  } catch {
    return null;
  }
  const parsed = coachReportSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}
