import {
  getAiPrompts as getActiveAiPrompts,
  getPromptsGeneratedAt,
  listPromptMeta,
} from './global-prompts.js';
import {
  AI_PROMPT_CATEGORIES,
  AI_PROMPT_KEYS,
  type AiPromptCategory,
  type AiPromptKey,
} from '../lib/prompt-keys.js';

// Re-exported so existing importers keep working; defined in lib/prompt-keys.ts to avoid a cycle.
export { AI_PROMPT_CATEGORIES, AI_PROMPT_KEYS };
export type { AiPromptCategory, AiPromptKey };

export type AiPromptRow = {
  promptKey: string;
  promptText: string;
  category: string;
  description: string | null;
  updatedAt: string;
};

/** Every prompt as a flat `key -> text` map. In-memory; no query, no cache. */
export function getAiPrompts(): Record<string, string> {
  return getActiveAiPrompts();
}

/**
 * Full rows for the admin UI. Read-only now — prompts are edited in the sdr_rp_prompts repo, so
 * `updatedAt` is the bundle's build time rather than a per-row timestamp.
 */
export function listAiPrompts(): AiPromptRow[] {
  const prompts = getActiveAiPrompts();
  const meta = listPromptMeta();
  const updatedAt = getPromptsGeneratedAt();

  return Object.keys(prompts)
    .map((promptKey) => ({
      promptKey,
      promptText: prompts[promptKey] ?? '',
      category: meta[promptKey]?.category ?? 'generate',
      description: meta[promptKey]?.description || null,
      updatedAt,
    }))
    .sort((a, b) => a.category.localeCompare(b.category) || a.promptKey.localeCompare(b.promptKey));
}

/**
 * Parse a coach pillar definition (newline-separated `key|label|description` lines)
 * into a structured array. Lines missing pieces are skipped.
 */
export function parsePillarLines(text: string): { key: string; label: string; description: string }[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const parts = line.split('|').map((p) => p.trim());
      if (parts.length < 3 || !parts[0] || !parts[1]) return null;
      return { key: parts[0], label: parts[1], description: parts.slice(2).join('|') };
    })
    .filter((p): p is { key: string; label: string; description: string } => p !== null);
}
