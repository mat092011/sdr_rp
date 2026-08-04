import { config } from '../../config.js';
import { createTtlCache } from '../../lib/cache.js';
import { PLATFORM_TENANT_ID } from '../../lib/constants.js';
import { getDb } from '../../lib/db.js';
import { logger } from '../../lib/logger.js';
import type { TenantSettings } from '../../types/index.js';
import type { OpenRouterRouting } from './openrouter.js';

/**
 * Which text model the gateway is running, changeable at runtime.
 *
 * Stored in `tenants.settings.aiModels` on the **platform** tenant — a platform-wide setting that
 * happens to live on a tenant row, so it needs no new table and reuses the encrypted-credential
 * neighbourhood the super-admin already manages. It is never read per-tenant: a tenant on a
 * different model would make "the model is bad" indistinguishable from "that tenant is bad".
 *
 * The env default is the floor, not a seed: an environment with no row behaves exactly as it did
 * before this existed, and a database that cannot be read serves the env value rather than failing
 * a generation.
 *
 * Only the `text` capability is switchable. Train pins `AI_TRAIN_MODEL` / `AI_COACH_MODEL` at its
 * own call sites, research/STT/TTS/Realtime are provider-locked.
 */
export interface TextModelSlot {
  model: string;
  routing?: OpenRouterRouting;
  /** Where `model` came from — surfaced in the admin UI so "unset" is visibly different from "set to the default". */
  source: 'db' | 'env';
}

export type PlatformSettingsLoader = () => Promise<TenantSettings | null>;

const CACHE_TTL_MS = 60_000;
const CACHE_KEY = 'text';

const cache = createTtlCache<string, TextModelSlot>(CACHE_TTL_MS);

async function loadPlatformSettings(): Promise<TenantSettings | null> {
  const row = await getDb()
    .selectFrom('tenants')
    .select('settings')
    .where('id', '=', PLATFORM_TENANT_ID)
    .executeTakeFirst();
  return row?.settings ?? null;
}

/** Resolve the active text model. `loader` is injectable so the config can be tested without a database. */
export async function resolveTextModel(loader: PlatformSettingsLoader = loadPlatformSettings): Promise<TextModelSlot> {
  const cached = cache.get(CACHE_KEY);
  if (cached) return cached;

  let text: NonNullable<TenantSettings['aiModels']>['text'];
  try {
    text = (await loader())?.aiModels?.text;
  } catch (error) {
    // A generation must not fail because the config lookup did. Not cached, so the next request retries.
    logger.error({ err: error }, 'platform model config lookup failed — falling back to the env model');
    return { model: config.AI_DEFAULT_TEXT_MODEL, source: 'env' };
  }

  const routing: OpenRouterRouting = {
    ...(text?.fallbacks?.length ? { fallbacks: text.fallbacks } : {}),
    ...(text?.sort ? { sort: text.sort } : {}),
  };
  const slot: TextModelSlot = {
    model: text?.model || config.AI_DEFAULT_TEXT_MODEL,
    ...(Object.keys(routing).length ? { routing } : {}),
    source: text?.model ? 'db' : 'env',
  };
  cache.set(CACHE_KEY, slot);
  return slot;
}

/** Called by the admin write path — without it a change waits out the TTL and looks like it did nothing. */
export function invalidateModelConfig(): void {
  cache.delete(CACHE_KEY);
}
