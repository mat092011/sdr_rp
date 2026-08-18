/**
 * `C6c` — the sales vocabulary every Train call biases the recogniser towards, whatever its language.
 *
 * Keyterms already carry the persona's name, title and company plus the product being pitched: the
 * words that change per call. This is the other half — the words that never change, and that a
 * general recogniser gets wrong for a specific reason. A rep speaking Russian or German still says
 * "cold outreach" and "discovery call" in English, and with `AI_DEEPGRAM_MULTILINGUAL` off the stream
 * is decoded by a single-language model that has no reason to expect them. Prod on 2026-08-18
 * returned "Amazon" and "Sales team" correctly from a Russian call and mangled "Cold outreach" in the
 * same breath — a household proper noun survives a language mismatch; jargon does not.
 *
 * **English only, deliberately.** These are terms reps code-switch *into* from another language, so a
 * per-language table would miss the exact case that motivated the list. Terms the rep says in their
 * own language are already in that language's model.
 *
 * Kept on the gateway rather than beside the client's per-call terms: it is product knowledge, not
 * call state, so it stays out of the JS bundle and cannot drift with a stale frontend — the same
 * reasoning that puts `idle-lines.ts` here. Appended *after* the call's own terms, so the persona and
 * product always win the `MAX_KEYTERMS` cap.
 */
export const STATIC_STT_KEYTERMS: readonly string[] = [
  // Outbound motion — the phrases that named this defect.
  'cold outreach',
  'cold call',
  'cold email',
  'outbound',
  'prospecting',
  'follow-up',
  'touchpoint',
  'cadence',
  // The call itself.
  'discovery call',
  'demo',
  'pitch',
  'objection',
  'pain point',
  'use case',
  'onboarding',
  // Pipeline and commercials.
  'pipeline',
  'lead',
  'deal',
  'quota',
  'churn',
  'renewal',
  'upsell',
  'close rate',
  'conversion rate',
  // Roles and org shapes a prospect names back.
  'SDR',
  'AE',
  'sales team',
  'revenue team',
  'decision maker',
  'stakeholder',
  'procurement',
  // Product category words this product is pitched with.
  'CRM',
  'AI',
  'automation',
  'integration',
  'workflow',
];
