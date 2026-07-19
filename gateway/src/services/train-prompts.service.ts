import { supabaseAdmin } from '../lib/supabase.js';
import { createTtlCache } from '../lib/cache.js';
import { logger } from '../lib/logger.js';

// TTL 5 min — busted on prompt writes; short enough to not surprise admins.
const trainPromptsCache = createTtlCache<string, TrainPrompts>(5 * 60_000);

export const PROMPT_KEYS = [
  'chat_system',
  'chat_personality_skeptical',
  'chat_personality_friendly',
  'chat_personality_busy',
  'chat_personality_analytical',
  'chat_personality_champion',
  'coach_system',
  'realtime_coach_hint',
  // Behavior matrix: call_type x difficulty
  'chat_matrix_cold_call_warm',
  'chat_matrix_cold_call_realistic',
  'chat_matrix_cold_call_brutal',
  'chat_matrix_discovery_warm',
  'chat_matrix_discovery_realistic',
  'chat_matrix_discovery_brutal',
  'chat_matrix_demo_warm',
  'chat_matrix_demo_realistic',
  'chat_matrix_demo_brutal',
  'chat_matrix_closing_warm',
  'chat_matrix_closing_realistic',
  'chat_matrix_closing_brutal',
  'chat_matrix_negotiation_warm',
  'chat_matrix_negotiation_realistic',
  'chat_matrix_negotiation_brutal',
] as const;

export type PromptKey = (typeof PROMPT_KEYS)[number];

export type TrainPrompts = Record<PromptKey, string>;

/** Fetch resolved prompts for a tenant: global defaults overridden by tenant-specific rows. */
export async function getTrainPrompts(tenantId: string): Promise<TrainPrompts> {
  const cached = trainPromptsCache.get(tenantId);
  if (cached) return cached;

  const { data, error } = await supabaseAdmin
    .from('train_prompts')
    .select('prompt_key, prompt_text, tenant_id')
    .or(`tenant_id.is.null,tenant_id.eq.${tenantId}`);

  if (error) throw error;

  const rows = (data ?? []) as { prompt_key: string; prompt_text: string; tenant_id: string | null }[];

  const merged: Partial<TrainPrompts> = {};

  // Apply globals first, then tenant overrides on top
  for (const row of rows.filter((r) => r.tenant_id === null)) {
    merged[row.prompt_key as PromptKey] = row.prompt_text;
  }
  for (const row of rows.filter((r) => r.tenant_id !== null)) {
    merged[row.prompt_key as PromptKey] = row.prompt_text;
  }

  const result = merged as TrainPrompts;
  trainPromptsCache.set(tenantId, result);
  return result;
}

/** Get only the tenant-specific overrides (not merged with globals). */
export async function getTenantPromptOverrides(
  tenantId: string,
): Promise<{ promptKey: string; promptText: string; updatedAt: string }[]> {
  const { data, error } = await supabaseAdmin
    .from('train_prompts')
    .select('prompt_key, prompt_text, updated_at')
    .eq('tenant_id', tenantId);

  if (error) throw error;

  return ((data ?? []) as { prompt_key: string; prompt_text: string; updated_at: string }[]).map(
    (r) => ({ promptKey: r.prompt_key, promptText: r.prompt_text, updatedAt: r.updated_at }),
  );
}

/** Get global defaults (tenant_id IS NULL). */
export async function getGlobalPrompts(): Promise<{ promptKey: string; promptText: string; updatedAt: string }[]> {
  const { data, error } = await supabaseAdmin
    .from('train_prompts')
    .select('prompt_key, prompt_text, updated_at')
    .is('tenant_id', null);

  if (error) throw error;

  return ((data ?? []) as { prompt_key: string; prompt_text: string; updated_at: string }[]).map(
    (r) => ({ promptKey: r.prompt_key, promptText: r.prompt_text, updatedAt: r.updated_at }),
  );
}

/** Upsert a prompt row (global or tenant). */
export async function upsertPrompt(
  tenantId: string | null,
  promptKey: string,
  promptText: string,
): Promise<void> {
  const now = new Date().toISOString();

  // Try update first
  const updateQuery = supabaseAdmin
    .from('train_prompts')
    .update({ prompt_text: promptText, updated_at: now })
    .eq('prompt_key', promptKey);

  const { data: updated, error: updateError } = await (tenantId
    ? updateQuery.eq('tenant_id', tenantId)
    : updateQuery.is('tenant_id', null)
  ).select('id');

  if (updateError) throw updateError;

  if (!updated || updated.length === 0) {
    const { error: insertError } = await supabaseAdmin
      .from('train_prompts')
      .insert({ tenant_id: tenantId, prompt_key: promptKey, prompt_text: promptText, updated_at: now });
    if (insertError) throw insertError;
  }

  // Bust: global change invalidates all tenants; tenant change invalidates just that tenant.
  if (tenantId) {
    trainPromptsCache.delete(tenantId);
  } else {
    trainPromptsCache.clear();
  }
}

/** Delete a tenant override (reverts to global). */
export async function deleteTenantPromptOverride(tenantId: string, promptKey: string): Promise<void> {
  const { error } = await supabaseAdmin
    .from('train_prompts')
    .delete()
    .eq('tenant_id', tenantId)
    .eq('prompt_key', promptKey);
  if (error) throw error;
  trainPromptsCache.delete(tenantId);
}

/** Get all tenant-saved prompt defaults (the tenant's custom baseline, separate from active overrides). */
export async function getTenantPromptDefaults(
  tenantId: string,
): Promise<{ promptKey: string; promptText: string; updatedAt: string }[]> {
  const { data, error } = await supabaseAdmin
    .from('tenant_prompt_defaults')
    .select('prompt_key, prompt_text, updated_at')
    .eq('tenant_id', tenantId);

  if (error) throw error;

  return ((data ?? []) as { prompt_key: string; prompt_text: string; updated_at: string }[]).map(
    (r) => ({ promptKey: r.prompt_key, promptText: r.prompt_text, updatedAt: r.updated_at }),
  );
}

/** Upsert a tenant prompt default row. */
export async function upsertTenantPromptDefault(
  tenantId: string,
  promptKey: string,
  promptText: string,
): Promise<void> {
  const now = new Date().toISOString();

  const { data: updated, error: updateError } = await supabaseAdmin
    .from('tenant_prompt_defaults')
    .update({ prompt_text: promptText, updated_at: now })
    .eq('tenant_id', tenantId)
    .eq('prompt_key', promptKey)
    .select('id');

  if (updateError) throw updateError;

  if (!updated || updated.length === 0) {
    const { error: insertError } = await supabaseAdmin
      .from('tenant_prompt_defaults')
      .insert({ tenant_id: tenantId, prompt_key: promptKey, prompt_text: promptText, updated_at: now });
    if (insertError) throw insertError;
  }
}

/** Delete a tenant prompt default. */
export async function deleteTenantPromptDefault(tenantId: string, promptKey: string): Promise<void> {
  const { error } = await supabaseAdmin
    .from('tenant_prompt_defaults')
    .delete()
    .eq('tenant_id', tenantId)
    .eq('prompt_key', promptKey);
  if (error) throw error;
}

/** Replace {{key}} placeholders in a template. */
export function interpolate(template: string, vars: Record<string, string>): string {
  // A token the caller doesn't supply (e.g. a placeholder renamed in the DB prompt) still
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
      { placeholders: [...unresolved] },
      'interpolate: unresolved {{placeholders}} replaced with empty string — check the prompt template against the caller\'s vars',
    );
  }
  return result;
}
