import { getContractEntry } from '../lib/prompt-contract.js';
import { PROMPT_KEYS, type PromptKey, type TrainPrompts } from '../lib/prompt-keys.js';
import { logger } from '../lib/logger.js';
import { getTrainPrompts as getActiveTrainPrompts } from './global-prompts.js';

// Re-exported so existing importers keep working; defined in lib/prompt-keys.ts to avoid a cycle.
export { PROMPT_KEYS };
export type { PromptKey, TrainPrompts };

/**
 * Resolved train prompts.
 *
 * Every tenant gets the same text: per-tenant overrides were removed along with the prompt tables,
 * so this is a synchronous read of the in-memory bundle rather than a query plus a TTL cache.
 */
export function getTrainPrompts(): TrainPrompts {
  return getActiveTrainPrompts() as TrainPrompts;
}

/**
 * Replace {{key}} placeholders in a template.
 *
 * Pass `promptKey` whenever the template comes from the prompt bundle: outside production the
 * caller's variables are then checked against the contract, so a call site that starts supplying a
 * variable the contract does not declare — or stops supplying one it does — fails in `bun test`
 * rather than silently reaching the model. That check is what keeps PROMPT_CONTRACT honest, and
 * the contract is what the prompts repo's CI gate validates against.
 */
export function interpolate(
  template: string,
  vars: Record<string, string>,
  promptKey?: string,
): string {
  if (promptKey && process.env.NODE_ENV !== 'production') {
    const entry = getContractEntry(promptKey);
    if (!entry) {
      throw new Error(`interpolate: "${promptKey}" is not a known prompt key`);
    }
    const supplied = [...Object.keys(vars)].sort();
    const expected = [...entry.vars].sort();
    if (supplied.join(',') !== expected.join(',')) {
      throw new Error(
        `interpolate: ${promptKey} supplies [${supplied.join(', ')}] but the contract declares ` +
          `[${expected.join(', ')}]. Update PROMPT_CONTRACT in lib/prompt-contract.ts, then re-run ` +
          'scripts/export-prompt-contract.ts so the prompts repo sees the change.',
      );
    }
  }

  // A token the caller doesn't supply (e.g. a placeholder renamed in the prompt) still
  // resolves to '' so the call keeps working, but it silently deletes that prompt section —
  // warn so a broken prompt is visible in logs instead of only in model behaviour.
  const unresolved = new Set<string>();
  const result = template.replace(/\{\{(\w+)\}\}/g, (_, key: string) => {
    const value = vars[key];
    if (value === undefined) unresolved.add(key);
    return value ?? '';
  });
  if (unresolved.size > 0) {
    logger.warn(
      { promptKey, placeholders: [...unresolved] },
      'interpolate: unresolved {{placeholders}} replaced with empty string — check the prompt template against the caller\'s vars',
    );
  }
  return result;
}
