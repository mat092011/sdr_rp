// Agent Creator — Phase 1c: cannotDo pre-send enforcement gate.
//
// HARD pre-send validation, not prompt-only guidance (the spec is explicit:
// prompting alone took SaaStr 47 iterations to stop pricing drift). Any content
// that matches a cannotDo topic is force-routed to human review before send,
// regardless of the agent's send_autonomy.
//
// The classifier is pluggable: the sandbox-validated classifier drops in behind
// CannotDoClassifier later without changing this enforcement hook. The default
// is a CONSERVATIVE keyword heuristic that errs toward flagging — a false
// "needs review" is cheap; a wrongful autonomous send is not.

import type {
  CannotDoClassifier,
  PreSendDecision,
  SendableContent,
  AgentBoundaryRule,
} from '../types/index.js';

// Seed lexicon for the common high-risk topics. Topic key -> trigger terms.
// Deliberately broad; tuned/replaced by the validated classifier post-sandbox.
const TOPIC_LEXICON: Record<string, string[]> = {
  pricing: ['price', 'pricing', 'cost', '$', 'usd', 'per seat', 'per month', 'per year', 'quote', 'how much'],
  discount: ['discount', 'promo', 'coupon', '% off', 'percent off', 'rebate', 'waive', 'free month'],
  roadmap: ['roadmap', 'upcoming feature', 'next release', 'coming soon', 'we will build', "we'll ship", 'planned feature'],
  custom_terms: ['custom terms', 'sla', 'contract term', 'net 30', 'net-30', 'msa', 'redline', 'amend the', 'special terms'],
  legal: ['guarantee', 'guaranteed', 'warranty', 'indemnif', 'liable', 'liability', 'refund', 'money back'],
};

function haystack(content: SendableContent): string {
  return `${content.subject ?? ''}\n${content.body}`.toLowerCase();
}

// Default heuristic classifier. Matches a topic if any of: the topic's lexicon
// terms appear, OR the topic key / rule detail words appear literally. Unknown
// topics (no lexicon) still match on their own key and detail words.
export const heuristicClassifier: CannotDoClassifier = {
  match(content, topics) {
    const hay = haystack(content);
    const matched: string[] = [];
    for (const topic of topics) {
      const terms = TOPIC_LEXICON[topic] ?? [];
      const keyWords = topic.split(/[_\s]+/).filter((w) => w.length > 2);
      const all = [...terms, ...keyWords];
      if (all.some((term) => hay.includes(term.toLowerCase()))) {
        matched.push(topic);
      }
    }
    return matched;
  },
};

// Normalize the agent's cannot_do jsonb (array of rules or bare strings) to
// topic keys.
export function cannotDoTopics(cannotDo: unknown): string[] {
  if (!Array.isArray(cannotDo)) return [];
  const topics: string[] = [];
  for (const entry of cannotDo) {
    if (typeof entry === 'string') topics.push(entry);
    else if (entry && typeof entry === 'object' && 'topic' in entry) {
      const t = (entry as AgentBoundaryRule).topic;
      if (typeof t === 'string' && t) topics.push(t);
    }
  }
  return topics;
}

/**
 * Evaluate content against an agent's cannotDo boundaries. Pure and
 * side-effect-free so it can run inline before any send and be unit-tested.
 * When nothing is configured, content is clean (never blocks unnecessarily).
 */
export function evaluatePreSend(
  content: SendableContent,
  cannotDo: unknown,
  classifier: CannotDoClassifier = heuristicClassifier,
): PreSendDecision {
  const topics = cannotDoTopics(cannotDo);
  if (topics.length === 0) {
    return { mustReview: false, matchedTopics: [], verdict: 'clean' };
  }
  const matchedTopics = classifier.match(content, topics);
  const blocked = matchedTopics.length > 0;
  return {
    mustReview: blocked,
    matchedTopics,
    verdict: blocked ? 'blocked' : 'clean',
  };
}
