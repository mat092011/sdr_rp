import { createTtlCache } from '../lib/cache.js';
import { getDb } from '../lib/db.js';

const AI_PROMPTS_CACHE_KEY = '__all__';
// Single-entry cache; TTL 5 min — busted on any prompt edit via the admin UI.
const aiPromptsCache = createTtlCache<string, Record<string, string>>(5 * 60_000);

export const AI_PROMPT_CATEGORIES = [
  'generate',
  'research',
  'sequences',
  'coach',
  'campaign_chat',
  'assistant',
] as const;

export type AiPromptCategory = (typeof AI_PROMPT_CATEGORIES)[number];

export const AI_PROMPT_KEYS = [
  // generate
  'generate_system',
  'generate_user_template',
  'generate_framework_a',
  'generate_framework_b',
  'generate_framework_c',
  'generate_framework_d',
  // research
  'research_system',
  'research_user_template',
  // sequences
  'sequences_system',
  'sequences_user_template',
  // coach (user template + pillar lists; coach_system stays in train_prompts)
  'coach_user_template',
  'coach_pillars_cold_call',
  'coach_pillars_discovery',
  'coach_pillars_demo',
  'coach_pillars_closing',
  'coach_pillars_negotiation',
  'coach_pillars_objection_handling',
  // campaign_chat
  'campaign_chat_system',
  // assistant
  'assistant_system',
] as const;

export type AiPromptKey = (typeof AI_PROMPT_KEYS)[number];

export type AiPromptRow = {
  promptKey: string;
  promptText: string;
  category: string;
  description: string | null;
  updatedAt: string;
};

/** Fetch every prompt row as a flat `key -> text` map. */
export async function getAiPrompts(): Promise<Record<string, string>> {
  const cached = aiPromptsCache.get(AI_PROMPTS_CACHE_KEY);
  if (cached) return cached;

  const rows = await getDb()
    .selectFrom('ai_prompts')
    .select(['prompt_key', 'prompt_text'])
    .execute();

  const map: Record<string, string> = {};
  for (const row of rows) {
    map[row.prompt_key] = row.prompt_text;
  }
  aiPromptsCache.set(AI_PROMPTS_CACHE_KEY, map);
  return map;
}

/** Fetch full rows (with metadata) for admin UI. */
export async function listAiPrompts(): Promise<AiPromptRow[]> {
  const rows = await getDb()
    .selectFrom('ai_prompts')
    .select(['prompt_key', 'prompt_text', 'category', 'description', 'updated_at'])
    .orderBy('category', 'asc')
    .orderBy('prompt_key', 'asc')
    .execute();

  return rows.map((row) => ({
    promptKey: row.prompt_key,
    promptText: row.prompt_text,
    category: row.category,
    description: row.description,
    updatedAt: row.updated_at.toISOString(),
  }));
}

/** Update the text of an existing prompt row. Throws if the key does not exist. */
export async function updateAiPrompt(promptKey: string, promptText: string): Promise<void> {
  const updated = await getDb()
    .updateTable('ai_prompts')
    .set({ prompt_text: promptText, updated_at: new Date() })
    .where('prompt_key', '=', promptKey)
    .returning('id')
    .execute();

  if (updated.length === 0) {
    throw new Error(`Unknown ai_prompts key: ${promptKey}`);
  }
  aiPromptsCache.delete(AI_PROMPTS_CACHE_KEY);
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
