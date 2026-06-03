import type { TranscriptTurn } from '../../types';

const normalize = (s: string): string =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const tokenOverlap = (a: string, b: string): number => {
  const at = new Set(a.split(' ').filter(Boolean));
  const bt = b.split(' ').filter(Boolean);
  if (at.size === 0 || bt.length === 0) return 0;
  let hits = 0;
  for (const tok of bt) if (at.has(tok)) hits += 1;
  return hits / Math.max(at.size, bt.length);
};

/**
 * Index of the rep turn matching the report's worstMoment quote — the line to retry from.
 * The coach prompt asks for the "exact REP line", but the AI may trim/paraphrase, so this falls
 * back through substring then token-overlap matching, and finally to the last rep turn.
 * If there are no rep turns at all, returns transcript.length (prefix = whole transcript).
 */
export function findWorstRepTurn(transcript: TranscriptTurn[], quote?: string): number {
  const repIndexes = transcript
    .map((turn, i) => ({ turn, i }))
    .filter(({ turn }) => turn.role === 'rep');

  if (repIndexes.length === 0) return transcript.length;

  const lastRepIdx = repIndexes[repIndexes.length - 1]!.i;
  const q = quote ? normalize(quote) : '';
  if (!q) return lastRepIdx;

  // Exact normalized match.
  for (const { turn, i } of repIndexes) {
    if (normalize(turn.content) === q) return i;
  }

  // Substring match either direction.
  for (const { turn, i } of repIndexes) {
    const c = normalize(turn.content);
    if (c.includes(q) || q.includes(c)) return i;
  }

  // Best token overlap above a confidence threshold.
  let bestIdx = -1;
  let bestScore = 0;
  for (const { turn, i } of repIndexes) {
    const score = tokenOverlap(normalize(turn.content), q);
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }
  if (bestIdx !== -1 && bestScore >= 0.4) return bestIdx;

  // Fallback: retry from the rep's last line.
  return lastRepIdx;
}
