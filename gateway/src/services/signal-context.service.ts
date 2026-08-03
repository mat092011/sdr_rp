/**
 * Resolves a signal reference into the context lines a generation prompt sees.
 *
 * Why this exists: Research produces typed signal metadata — plausible owners,
 * the workflow touched, a timing statement, and an explicit list of what the
 * event does NOT prove — and the Generate boundary used to keep only
 * `summary`, forcing the writing model to reconstruct all of it from one
 * sentence. That reconstruction is where invented problems come from.
 *
 * The reference is resolved server-side from the persisted research run rather
 * than trusted from the request body, so the copy is grounded in what Research
 * actually found and not in something a client assembled.
 *
 * Shared by /ai/generate-emails and /ai/sequences so both paths ground copy the
 * same way.
 */
import { getResearchRun } from './research.service.js';

export interface SignalReference {
  researchRunId?: string;
  signalId?: string;
  /** Free-text fallback: a signal the user typed by hand, or a legacy client. */
  manualSignal?: string;
}

export interface ResolvedSignalContext {
  /** Prompt lines describing the signal; empty when there is nothing grounded. */
  lines: string[];
  /** True when the lines came from a persisted, researched signal. */
  resolved: boolean;
  /** Set when resolution succeeded — recorded in telemetry for attribution. */
  signalId?: string;
  /** The signal itself, so admission can judge it without a second lookup. */
  signal?: StoredSignal;
  /**
   * A stronger signal sitting unused in the same research run.
   *
   * Research returns up to six; the seller picks one, often the first. When a
   * sibling is verified, direct and carries a consequence while the chosen one
   * does not, saying so is worth more than any wording advice — it is the one
   * change that most improves the email, and only the seller can make it.
   */
  betterAlternative?: { id: string; summary: string };
}

/**
 * Rank a signal on what actually makes it usable: confirmed, close to the
 * recipient's work, and carrying a consequence rather than just a fact.
 */
function signalStrength(sig: StoredSignal): number {
  let score = 0;
  if (sig.verified === true) score += 3;
  if (sig.directness === 'direct') score += 3;
  else if (sig.directness === 'adjacent') score += 1;
  if (sig.secondOrderConsequence) score += 2;
  if (sig.strength === 'strong') score += 1;
  return score;
}

/** A persisted research signal. Every typed field may be absent on older runs. */
export interface StoredSignal {
  id?: string;
  summary?: string;
  type?: string;
  strength?: string;
  relevance?: string;
  verified?: boolean;
  eventDate?: string;
  sourceQuality?: string;
  directness?: string;
  candidateOwners?: string[];
  candidateWorkflows?: string[];
  whyNow?: string;
  /** What the event makes true for this buyer — the usable half of a signal. */
  secondOrderConsequence?: string;
  doesNotProve?: string[];
}

/**
 * Turn one stored signal into prompt lines.
 *
 * `doesNotProve` is deliberately rendered as a hard constraint rather than
 * background: it is the only part of the record that constrains what the model
 * may assert, and it reads as trivia unless stated as a prohibition.
 */
export function signalToLines(sig: StoredSignal): string[] {
  const lines: string[] = [];
  if (sig.summary) lines.push(`Trigger/Signal: ${sig.summary}`);
  if (sig.eventDate) lines.push(`Signal date: ${sig.eventDate}`);
  if (sig.type) lines.push(`Signal type: ${sig.type}`);

  // How far the event sits from this buyer, and how well sourced it is. Both
  // bound how confidently the copy may lean on it.
  if (sig.directness) lines.push(`Signal directness: ${sig.directness}`);
  if (sig.strength) lines.push(`Signal strength (researcher's judgement): ${sig.strength}`);
  if (sig.sourceQuality) lines.push(`Source quality: ${sig.sourceQuality}`);
  if (sig.verified !== undefined) {
    lines.push(
      sig.verified
        ? 'Source check: at least one source URL was reachable or matched a search citation.'
        : 'Source check: NOT confirmed — do not present this as established fact.',
    );
  }

  if (sig.candidateOwners?.length) {
    lines.push(`Roles that plausibly own the implied problem: ${sig.candidateOwners.join('; ')}`);
  }
  if (sig.candidateWorkflows?.length) {
    lines.push(`Work this touches: ${sig.candidateWorkflows.join('; ')}`);
  }
  if (sig.whyNow) lines.push(`Why now: ${sig.whyNow}`);
  // The bridge between an event and a reason to reply. A dated fact on its own
  // is trivia; what it makes true for this role is the personalisation.
  if (sig.secondOrderConsequence) {
    lines.push(
      `What this event makes true for them: ${sig.secondOrderConsequence}. Lead with this rather than the bare fact — but state it as what the event sets in motion, not as a problem you know they have.`,
    );
  }
  if (sig.relevance) lines.push(`Why it matters for outreach: ${sig.relevance}`);

  if (sig.doesNotProve?.length) {
    lines.push(
      `DO NOT CLAIM — this signal does not establish any of the following, so do not state or imply them: ${sig.doesNotProve.join('; ')}`,
    );
  }
  return lines;
}

/**
 * Resolve a signal reference to prompt lines.
 *
 * Falls back to the free-text signal whenever the reference cannot be resolved
 * — a deleted run, a stale id, or a client that never sent one — so a failed
 * lookup degrades to today's behaviour instead of dropping the signal.
 */
export async function resolveSignalContext(
  ref: SignalReference,
  tenantId: string,
  userId: string,
): Promise<ResolvedSignalContext> {
  const manualLines = ref.manualSignal ? [`Trigger/Signal: ${ref.manualSignal}`] : [];

  if (!ref.researchRunId || !ref.signalId) {
    return { lines: manualLines, resolved: false };
  }

  // getResearchRun is tenant- and user-scoped, so a reference to someone else's
  // run resolves to null and falls through to the manual text.
  const run = await getResearchRun(ref.researchRunId, tenantId, userId);
  if (!run) return { lines: manualLines, resolved: false };

  const signals = (run.signals ?? []) as StoredSignal[];
  const match =
    signals.find((s) => s.id === ref.signalId) ??
    // Positional fallback for runs persisted before ids existed; runToResult
    // hands these out as `legacy-<index>`.
    (ref.signalId.startsWith('legacy-')
      ? signals[Number(ref.signalId.slice('legacy-'.length))]
      : undefined);

  if (!match) return { lines: manualLines, resolved: false };

  const lines = signalToLines(match);
  if (lines.length === 0) return { lines: manualLines, resolved: false };

  // Only mention an alternative that is meaningfully better, not marginally.
  const chosenStrength = signalStrength(match);
  const better = signals
    .filter((s) => s !== match && s.summary)
    .map((s) => ({ signal: s, strength: signalStrength(s) }))
    .filter((s) => s.strength >= chosenStrength + 3)
    .sort((a, b) => b.strength - a.strength)[0];

  return {
    lines,
    resolved: true,
    signalId: ref.signalId,
    signal: match,
    betterAlternative: better?.signal.id
      ? { id: better.signal.id, summary: better.signal.summary ?? '' }
      : undefined,
  };
}
