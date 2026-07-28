import { createTtlCache } from '../lib/cache.js';
import { getDb } from '../lib/db.js';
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

  const rows = await getDb()
    .selectFrom('train_prompts')
    .select(['prompt_key', 'prompt_text', 'tenant_id'])
    .where((eb) =>
      eb.or([eb('tenant_id', 'is', null), eb('tenant_id', '=', tenantId)]),
    )
    .execute();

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
  const rows = await getDb()
    .selectFrom('train_prompts')
    .select(['prompt_key', 'prompt_text', 'updated_at'])
    .where('tenant_id', '=', tenantId)
    .execute();

  return rows.map((row) => ({
    promptKey: row.prompt_key,
    promptText: row.prompt_text,
    updatedAt: row.updated_at.toISOString(),
  }));
}

/** Get global defaults (tenant_id IS NULL). */
export async function getGlobalPrompts(): Promise<{ promptKey: string; promptText: string; updatedAt: string }[]> {
  const rows = await getDb()
    .selectFrom('train_prompts')
    .select(['prompt_key', 'prompt_text', 'updated_at'])
    .where('tenant_id', 'is', null)
    .execute();

  return rows.map((row) => ({
    promptKey: row.prompt_key,
    promptText: row.prompt_text,
    updatedAt: row.updated_at.toISOString(),
  }));
}

/** Upsert a prompt row (global or tenant). */
export async function upsertPrompt(
  tenantId: string | null,
  promptKey: string,
  promptText: string,
): Promise<void> {
  const db = getDb();
  const now = new Date();

  // Try update first
  let updateQuery = db
    .updateTable('train_prompts')
    .set({ prompt_text: promptText, updated_at: now })
    .where('prompt_key', '=', promptKey);

  updateQuery = tenantId
    ? updateQuery.where('tenant_id', '=', tenantId)
    : updateQuery.where('tenant_id', 'is', null);

  const updated = await updateQuery.executeTakeFirst();

  if (updated.numUpdatedRows === 0n) {
    await db
      .insertInto('train_prompts')
      .values({ tenant_id: tenantId, prompt_key: promptKey, prompt_text: promptText, updated_at: now })
      .execute();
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
  await getDb()
    .deleteFrom('train_prompts')
    .where('tenant_id', '=', tenantId)
    .where('prompt_key', '=', promptKey)
    .execute();
  trainPromptsCache.delete(tenantId);
}

/** Get all tenant-saved prompt defaults (the tenant's custom baseline, separate from active overrides). */
export async function getTenantPromptDefaults(
  tenantId: string,
): Promise<{ promptKey: string; promptText: string; updatedAt: string }[]> {
  const rows = await getDb()
    .selectFrom('tenant_prompt_defaults')
    .select(['prompt_key', 'prompt_text', 'updated_at'])
    .where('tenant_id', '=', tenantId)
    .execute();

  return rows.map((row) => ({
    promptKey: row.prompt_key,
    promptText: row.prompt_text,
    updatedAt: row.updated_at.toISOString(),
  }));
}

/** Upsert a tenant prompt default row. */
export async function upsertTenantPromptDefault(
  tenantId: string,
  promptKey: string,
  promptText: string,
): Promise<void> {
  const db = getDb();
  const now = new Date();

  const updated = await db
    .updateTable('tenant_prompt_defaults')
    .set({ prompt_text: promptText, updated_at: now })
    .where('tenant_id', '=', tenantId)
    .where('prompt_key', '=', promptKey)
    .executeTakeFirst();

  if (updated.numUpdatedRows === 0n) {
    await db
      .insertInto('tenant_prompt_defaults')
      .values({ tenant_id: tenantId, prompt_key: promptKey, prompt_text: promptText, updated_at: now })
      .execute();
  }
}

/** Delete a tenant prompt default. */
export async function deleteTenantPromptDefault(tenantId: string, promptKey: string): Promise<void> {
  await getDb()
    .deleteFrom('tenant_prompt_defaults')
    .where('tenant_id', '=', tenantId)
    .where('prompt_key', '=', promptKey)
    .execute();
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
