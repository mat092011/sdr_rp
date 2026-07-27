import { supabaseAdmin } from '../lib/supabase.js';
import { createTtlCache } from '../lib/cache.js';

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
  'teleprompter',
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
  // teleprompter (Phase 2 live-call cue engine)
  'teleprompter_system',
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

  const { data, error } = await supabaseAdmin
    .from('ai_prompts')
    .select('prompt_key, prompt_text');

  if (error) throw error;

  const map: Record<string, string> = {};
  for (const row of (data ?? []) as { prompt_key: string; prompt_text: string }[]) {
    map[row.prompt_key] = row.prompt_text;
  }
  aiPromptsCache.set(AI_PROMPTS_CACHE_KEY, map);
  return map;
}

/** Fetch full rows (with metadata) for admin UI. */
export async function listAiPrompts(): Promise<AiPromptRow[]> {
  const { data, error } = await supabaseAdmin
    .from('ai_prompts')
    .select('prompt_key, prompt_text, category, description, updated_at')
    .order('category', { ascending: true })
    .order('prompt_key', { ascending: true });

  if (error) throw error;

  return ((data ?? []) as {
    prompt_key: string;
    prompt_text: string;
    category: string;
    description: string | null;
    updated_at: string;
  }[]).map((r) => ({
    promptKey: r.prompt_key,
    promptText: r.prompt_text,
    category: r.category,
    description: r.description,
    updatedAt: r.updated_at,
  }));
}

/** Update the text of an existing prompt row. Throws if the key does not exist. */
export async function updateAiPrompt(promptKey: string, promptText: string): Promise<void> {
  const { data, error } = await supabaseAdmin
    .from('ai_prompts')
    .update({ prompt_text: promptText, updated_at: new Date().toISOString() })
    .eq('prompt_key', promptKey)
    .select('id');

  if (error) throw error;
  if (!data || data.length === 0) {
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
