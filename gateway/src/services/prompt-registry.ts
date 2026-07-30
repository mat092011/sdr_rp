/**
 * Declares which routes actually read each editable prompt, and which
 * placeholders they supply.
 *
 * This exists because of a specific, expensive failure: `/ai/sequences` built
 * its prompts in TypeScript while `sequences_system` and
 * `sequences_user_template` sat editable in the super-admin UI. Someone copied a
 * known-good prompt into those fields, verified the readback, saw no behaviour
 * change, and reasonably concluded the model was at fault. Days went into the
 * wrong layer.
 *
 * A grep cannot replace this. `generate_framework_a` is never mentioned in
 * source — the route composes `generate_framework_${framework}` at runtime — so
 * static search reports it as dead when it is live.
 *
 * Hand-maintained, and therefore guarded: prompt-registry.test asserts every key
 * in AI_PROMPT_KEYS appears here, so adding a prompt without declaring its
 * consumer fails the build rather than quietly creating another dead control.
 */
import { AI_PROMPT_KEYS, type AiPromptKey } from './ai-prompts.service.js';

export interface PromptUsage {
  key: AiPromptKey;
  /** Routes that read this prompt. Empty means nothing reads it. */
  routes: string[];
  /** Placeholders the consuming route supplies. */
  placeholders: string[];
  /** Set when the key is resolved by composition rather than named literally. */
  note?: string;
}

export const PROMPT_REGISTRY: PromptUsage[] = [
  // ── generate (single email, frameworks A–D) ──
  { key: 'generate_system', routes: ['POST /ai/generate-emails'], placeholders: [] },
  {
    key: 'generate_user_template',
    routes: ['POST /ai/generate-emails'],
    placeholders: ['context', 'frameworkInstruction'],
  },
  ...(['a', 'b', 'c', 'd'] as const).map((letter) => ({
    key: `generate_framework_${letter}` as AiPromptKey,
    routes: ['POST /ai/generate-emails'],
    placeholders: [],
    note: 'Resolved dynamically as generate_framework_${framework}; not greppable.',
  })),

  // ── research ──
  { key: 'research_system', routes: ['POST /ai/research'], placeholders: ['today'] },
  { key: 'research_user_template', routes: ['POST /ai/research'], placeholders: ['context', 'today'] },

  // ── sequences ──
  { key: 'sequences_system', routes: ['POST /ai/sequences'], placeholders: ['tenantContext'] },
  {
    key: 'sequences_user_template',
    routes: ['POST /ai/sequences'],
    placeholders: ['context', 'sequenceLength'],
  },

  // ── coach ──
  {
    key: 'coach_user_template',
    routes: ['POST /ai/coach-report'],
    placeholders: ['callType', 'transcript', 'durationMinutes', 'finalWarmth', 'turnCount'],
  },
  ...([
    'cold_call',
    'discovery',
    'demo',
    'closing',
    'negotiation',
    'objection_handling',
  ] as const).map((callType) => ({
    key: `coach_pillars_${callType}` as AiPromptKey,
    routes: ['POST /ai/coach-report'],
    placeholders: [],
    note: 'Resolved dynamically as coach_pillars_${callType}; not greppable.',
  })),

  // ── campaign chat / assistant ──
  { key: 'campaign_chat_system', routes: ['POST /ai/campaign-chat'], placeholders: [] },
  { key: 'assistant_system', routes: ['POST /ai/assistant'], placeholders: [] },
];

const BY_KEY = new Map(PROMPT_REGISTRY.map((entry) => [entry.key, entry]));

export function promptUsage(key: string): PromptUsage | undefined {
  return BY_KEY.get(key as AiPromptKey);
}

/**
 * Keys no route reads. A non-empty result is a bug waiting to waste someone's
 * afternoon, so the admin UI marks these explicitly rather than leaving the
 * editor looking functional.
 */
export function unusedPromptKeys(): AiPromptKey[] {
  return AI_PROMPT_KEYS.filter((key) => (BY_KEY.get(key)?.routes.length ?? 0) === 0);
}

/** Keys declared here that AI_PROMPT_KEYS no longer contains (stale registry). */
export function undeclaredPromptKeys(): string[] {
  const known = new Set<string>(AI_PROMPT_KEYS);
  return PROMPT_REGISTRY.map((e) => e.key).filter((key) => !known.has(key));
}

/** Keys in AI_PROMPT_KEYS with no registry entry at all. */
export function unregisteredPromptKeys(): AiPromptKey[] {
  return AI_PROMPT_KEYS.filter((key) => !BY_KEY.has(key));
}

/**
 * Placeholders present in the stored text but not supplied by any consuming
 * route. `interpolate()` resolves these to an empty string, which silently
 * deletes whatever section of the prompt depended on them.
 */
export function unsuppliedPlaceholders(key: string, promptText: string): string[] {
  const declared = new Set(promptUsage(key)?.placeholders ?? []);
  const found = new Set<string>();
  for (const match of promptText.matchAll(/\{\{(\w+)\}\}/g)) {
    const token = match[1];
    if (token && !declared.has(token)) found.add(token);
  }
  return [...found];
}
