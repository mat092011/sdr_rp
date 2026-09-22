import { createHash } from 'node:crypto';
import {
  AI_PROMPT_KEYS,
  PROMPT_KEYS,
  type AiPromptKey,
  type PromptKey,
} from './prompt-keys.js';

/**
 * The contract between the gateway and the prompt text that lives in the sdr_rp_prompts repo.
 *
 * `vars`         — the complete set of {{placeholders}} the gateway supplies at the call site.
 *                  An allowed *superset*: a prompt may use any of these, or none of them.
 * `requiredVars` — subset of `vars` that a prompt MUST still reference for the feature to work.
 * `rule`         — an extra structural check beyond placeholders (see below).
 *
 * Why the two sets instead of one exact list: the prompts live in a different repo than the code
 * that renders them, so an exact match would deadlock every change. The app could not ship a var
 * no prompt uses yet, and no prompt could use a var the contract lacks. With the split:
 *
 *   adding a var    — app ships it in `vars` only; a later prompt PR starts using it.
 *   removing a var  — prompt PR stops using it (still allowed); a later app PR drops it from both.
 *   making it       — add to `requiredVars` once every prompt already references it.
 *   mandatory
 *
 * Neither repo ever blocks the other, and neither can go red because of the other's timing.
 *
 * This table is the single source consumed by three places, so it cannot quietly rot:
 *   - `interpolate()` checks caller vars against it outside production
 *   - `scripts/export-prompt-contract.ts` serialises it for the prompts repo's CI gate
 *   - the gateway's prompt loader re-validates every artifact against it before swapping it in
 */

export type PromptContractRule = 'noPlaceholders' | 'pillarLines';

export interface PromptContractEntry {
  kind: 'train' | 'ai';
  vars: readonly string[];
  requiredVars: readonly string[];
  rule?: PromptContractRule;
  /** Stored and editable but read by no call site. Kept to preserve existing behaviour. */
  deprecated?: true;
}

type AnyPromptKey = PromptKey | AiPromptKey;

/**
 * `chat_matrix_*` and `chat_personality_*` must contain no placeholders at all.
 *
 * Their bodies are passed as *values* into `interpolate(prompts.chat_system, { …difficultyPrompt,
 * personalityNote })` in `services/train-prompt-builder.ts:39-48`. `String.replace` does not rescan
 * text it has just inserted, so a `{{x}}` inside one of these bodies is never resolved and reaches
 * the model literally.
 */
const NO_PLACEHOLDERS = {
  kind: 'train',
  vars: [],
  requiredVars: [],
  rule: 'noPlaceholders',
} as const satisfies PromptContractEntry;

/** `coach_pillars_*` are parsed line-by-line as `key|label|description` by `parsePillarLines()`. */
const PILLAR_LINES = {
  kind: 'ai',
  vars: [],
  requiredVars: [],
  rule: 'pillarLines',
} as const satisfies PromptContractEntry;

/** Plain text with no placeholders and no structural format. */
const PLAIN_AI = {
  kind: 'ai',
  vars: [],
  requiredVars: [],
} as const satisfies PromptContractEntry;

export const PROMPT_CONTRACT = {
  // ── train ───────────────────────────────────────────────────────────────────
  // services/train-prompt-builder.ts:39
  chat_system: {
    kind: 'train',
    vars: [
      'name',
      'title',
      'company',
      'callType',
      'language',
      'difficultyLabel',
      'difficultyPrompt',
      'personalityNote',
    ],
    // Without these the simulator loses its difficulty behaviour and answers in the wrong language.
    requiredVars: ['difficultyPrompt', 'language'],
  },
  // routes/ai/coach.ts:91. No requiredVars: a placeholder-free seed prompt is valid and covered by
  // gateway/test/coach-prompt.test.ts ("leaves a placeholder-free (seed) prompt unchanged").
  coach_system: {
    kind: 'train',
    vars: [
      'prospectName',
      'prospectTitle',
      'prospectCompany',
      'finalWarmth',
      'difficulty',
      'callType',
      'context',
    ],
    requiredVars: [],
  },
  // routes/ai/coach-hint.ts — the live in-call tip. The transcript is NOT a variable: it rides as a
  // separate user message, so this system prompt stays a stable cache prefix across a whole call.
  coach_hint: {
    kind: 'train',
    vars: ['hintLanguage', 'callType'],
    requiredVars: ['callType'],
  },

  chat_personality_skeptical: NO_PLACEHOLDERS,
  chat_personality_friendly: NO_PLACEHOLDERS,
  chat_personality_busy: NO_PLACEHOLDERS,
  chat_personality_analytical: NO_PLACEHOLDERS,
  chat_personality_champion: NO_PLACEHOLDERS,

  chat_matrix_cold_call_warm: NO_PLACEHOLDERS,
  chat_matrix_cold_call_realistic: NO_PLACEHOLDERS,
  chat_matrix_cold_call_brutal: NO_PLACEHOLDERS,
  chat_matrix_discovery_warm: NO_PLACEHOLDERS,
  chat_matrix_discovery_realistic: NO_PLACEHOLDERS,
  chat_matrix_discovery_brutal: NO_PLACEHOLDERS,
  chat_matrix_demo_warm: NO_PLACEHOLDERS,
  chat_matrix_demo_realistic: NO_PLACEHOLDERS,
  chat_matrix_demo_brutal: NO_PLACEHOLDERS,
  chat_matrix_closing_warm: NO_PLACEHOLDERS,
  chat_matrix_closing_realistic: NO_PLACEHOLDERS,
  chat_matrix_closing_brutal: NO_PLACEHOLDERS,
  chat_matrix_negotiation_warm: NO_PLACEHOLDERS,
  chat_matrix_negotiation_realistic: NO_PLACEHOLDERS,
  chat_matrix_negotiation_brutal: NO_PLACEHOLDERS,

  // ── ai ──────────────────────────────────────────────────────────────────────
  // routes/ai/generate-emails.ts:70 — used as a system prompt verbatim, no interpolation.
  generate_system: PLAIN_AI,
  // routes/ai/generate-emails.ts:71
  generate_user_template: {
    kind: 'ai',
    vars: ['context', 'frameworkInstruction', 'tenantContext'],
    requiredVars: ['context', 'frameworkInstruction'],
  },
  // Selected by framework and injected into generate_user_template as {{frameworkInstruction}}.
  generate_framework_a: PLAIN_AI,
  generate_framework_b: PLAIN_AI,
  generate_framework_c: PLAIN_AI,
  generate_framework_d: PLAIN_AI,

  // routes/ai/research.ts:321
  research_system: { kind: 'ai', vars: ['today', 'tenantContext'], requiredVars: [] },
  // routes/ai/research.ts:324
  research_user_template: { kind: 'ai', vars: ['context', 'today'], requiredVars: ['context'] },

  // routes/ai/sequences.ts. No longer dead on this branch: the route stopped building its prompts
  // in TypeScript and reads these two at request time, so their text governs runtime. `context`
  // carries the whole resolved evidence block (prospect, signal, capability, proof, buyer segment)
  // and `sequenceLength` the number of touches the evidence can carry — a prompt hard-coding five
  // fights the route's own expected-count check once `variableSequences` is on.
  //
  // These were declared on main ahead of that route change for a reason worth keeping: the prompts
  // repo already referenced the placeholders, so every artifact from v2026.07.31-7 onward was
  // refused by the deploy pre-flight against a contract that omitted them.
  //
  // requiredVars stays empty until a released artifact references {{context}}. Promoting it earlier
  // would fail the bundled baseline, which is still the pre-change text.
  sequences_system: { kind: 'ai', vars: ['tenantContext'], requiredVars: [] },
  sequences_user_template: { kind: 'ai', vars: ['context', 'sequenceLength'], requiredVars: [] },

  // routes/ai/coach.ts:139
  coach_user_template: {
    kind: 'ai',
    vars: ['callType', 'transcript', 'durationMinutes', 'finalWarmth', 'turnCount', 'pillarsSchema'],
    // The report is unrenderable without the call itself and the pillar schema to score against.
    requiredVars: ['transcript', 'pillarsSchema'],
  },
  coach_pillars_cold_call: PILLAR_LINES,
  coach_pillars_discovery: PILLAR_LINES,
  coach_pillars_demo: PILLAR_LINES,
  coach_pillars_closing: PILLAR_LINES,
  coach_pillars_negotiation: PILLAR_LINES,
  coach_pillars_objection_handling: PILLAR_LINES,

  // routes/ai/campaign-chat.ts:91
  campaign_chat_system: {
    kind: 'ai',
    vars: ['goal', 'companyBackground', 'collected'],
    requiredVars: ['goal', 'collected'],
  },
  // routes/ai/assistant.ts:74 and :109
  assistant_system: {
    kind: 'ai',
    vars: ['language', 'currentPage', 'userName', 'brand'],
    requiredVars: ['language'],
  },
} as const satisfies Record<AnyPromptKey, PromptContractEntry>;

/**
 * Compile-time exhaustiveness: adding a key to PROMPT_KEYS or AI_PROMPT_KEYS without a contract
 * entry makes this line a type error. `satisfies Record<AnyPromptKey, …>` above catches the same
 * case; this catches the reverse (a contract entry for a key that no longer exists).
 */
type _NoOrphanContractKeys = Exclude<keyof typeof PROMPT_CONTRACT, AnyPromptKey> extends never
  ? true
  : ['contract has entries for unknown prompt keys', Exclude<keyof typeof PROMPT_CONTRACT, AnyPromptKey>];
const _contractKeysAreKnown: _NoOrphanContractKeys = true;
void _contractKeysAreKnown;

export function getContractEntry(key: string): PromptContractEntry | undefined {
  return (PROMPT_CONTRACT as Record<string, PromptContractEntry>)[key];
}

/**
 * Fingerprint of the contract this binary was compiled with.
 *
 * Prompts and code deploy on separate cadences, so an artifact can be validated in CI against a
 * newer contract than the target environment actually runs. The gateway would reject it on load and
 * the deploy would auto-revert — safe, but the failure lands *after* the swap and reads as "the
 * deploy did nothing". Shipping this hash inside the artifact lets the deploy compare it against
 * the live gateway and refuse before touching anything.
 *
 * Keys are sorted so the hash depends on contract content, not declaration order.
 */
function canonicalise(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalise);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => [k, canonicalise(v)]),
    );
  }
  return value;
}

export function promptContractHash(): string {
  return createHash('sha256').update(JSON.stringify(canonicalise(PROMPT_CONTRACT))).digest('hex').slice(0, 16);
}

/** Every key the contract covers, train first, in the order the two key arrays declare them. */
export const ALL_PROMPT_KEYS: readonly AnyPromptKey[] = [...PROMPT_KEYS, ...AI_PROMPT_KEYS];

/** Extract the distinct `{{placeholder}}` names used in a prompt body. */
export function extractPlaceholders(text: string): string[] {
  const names = [...text.matchAll(/\{\{(\w+)\}\}/g)]
    .map((m) => m[1])
    .filter((name): name is string => name !== undefined);
  return [...new Set(names)];
}

/**
 * Validate a full set of prompt texts against this binary's contract.
 *
 * The prompts repo's CI gate runs the same rules from the exported contract.json, but that gate
 * only knows the contract as it stood when the artifact was built. Because prompts now deploy
 * independently of the app, the running gateway must re-check the artifact against the contract it
 * was actually compiled with — otherwise a prompt could arrive demanding input this code does not
 * send, which is exactly the coach outage that gateway/test/coach-prompt.test.ts guards.
 *
 * Returns every problem rather than the first, so one reload attempt reports the whole picture.
 */
export function validatePromptBundle(
  prompts: Record<string, string>,
  limits: { maxTrain: number; maxAi: number; invalidChars: RegExp },
): string[] {
  const errors: string[] = [];

  for (const key of Object.keys(prompts)) {
    if (!getContractEntry(key)) errors.push(`${key}: not a known prompt key`);
  }

  for (const key of ALL_PROMPT_KEYS) {
    const entry = getContractEntry(key);
    if (!entry) continue;
    const text = prompts[key];

    if (text === undefined) {
      errors.push(`${key}: missing`);
      continue;
    }
    if (text.trim().length === 0) {
      errors.push(`${key}: empty`);
      continue;
    }

    const max = entry.kind === 'train' ? limits.maxTrain : limits.maxAi;
    if (text.length > max) errors.push(`${key}: too long — max ${max}, got ${text.length}`);

    const badChar = text.match(limits.invalidChars);
    if (badChar?.index !== undefined) {
      errors.push(`${key}: invalid control character at position ${badChar.index}`);
    }

    const used = extractPlaceholders(text);

    if (entry.rule === 'noPlaceholders') {
      // See NO_PLACEHOLDERS above — these are injected as values and never re-scanned.
      if (used.length > 0) {
        errors.push(`${key}: must contain no placeholders, found ${used.map((v) => `{{${v}}}`).join(', ')}`);
      }
    } else {
      const unknown = used.filter((v) => !entry.vars.includes(v));
      if (unknown.length > 0) {
        errors.push(
          `${key}: uses ${unknown.map((v) => `{{${v}}}`).join(', ')} which the gateway never supplies` +
            (entry.vars.length ? ` (allowed: ${entry.vars.join(', ')})` : ' (this prompt takes no variables)'),
        );
      }
      const missing = entry.requiredVars.filter((v) => !used.includes(v));
      if (missing.length > 0) {
        errors.push(`${key}: must reference ${missing.map((v) => `{{${v}}}`).join(', ')}`);
      }
    }

    if (entry.rule === 'pillarLines') {
      const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
      // Mirrors parsePillarLines() in services/ai-prompts.service.ts, which silently skips
      // malformed lines — a whole pillar vanishing from the report is otherwise invisible.
      const malformed = lines.filter((line) => {
        const parts = line.split('|').map((p) => p.trim());
        return parts.length < 3 || !parts[0] || !parts[1];
      });
      if (malformed.length > 0) {
        errors.push(`${key}: ${malformed.length} line(s) are not \`key|label|description\` — first: "${malformed[0]}"`);
      }
      if (lines.length === 0) errors.push(`${key}: defines no pillars`);
    }
  }

  return errors;
}
