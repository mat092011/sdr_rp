import { config } from '../../config.js';
import { getDb } from '../../lib/db.js';
import { logger } from '../../lib/logger.js';
import { createTtlCache } from '../../lib/cache.js';
import { PLATFORM_TENANT_ID } from '../../lib/constants.js';
import { decrypt } from '../encryption.js';
import type { AiCredentialProviderId, AiProviderCredentials, AiProviderId } from './contracts.js';
import { AiProviderError } from './contracts.js';

interface CredentialRow {
  provider: AiCredentialProviderId;
  api_key_enc: string;
  base_url: string | null;
}

const cache = createTtlCache<string, AiProviderCredentials>(5 * 60_000);

function envPlatformCredentials(provider: AiCredentialProviderId): AiProviderCredentials | null {
  if (provider === 'openai') {
    return config.AI_OPENAI_API_KEY ? { apiKey: config.AI_OPENAI_API_KEY } : null;
  }
  if (provider === 'cartesia') {
    // No base_url — Cartesia's endpoint/version live in config, not the credential (plan §3.5).
    return config.AI_CARTESIA_API_KEY ? { apiKey: config.AI_CARTESIA_API_KEY } : null;
  }
  if (provider === 'deepgram') {
    // No base_url either — AI_DEEPGRAM_BASE_URL / AI_DEEPGRAM_WS_URL own the endpoint, so rotating
    // the key never has to restate it.
    return config.AI_DEEPGRAM_API_KEY ? { apiKey: config.AI_DEEPGRAM_API_KEY } : null;
  }
  if (provider === 'openai-compatible-train') {
    // E13: both halves are required. A key without an endpoint cannot reach a Compatible provider, and
    // silently borrowing the shared endpoint would reintroduce the coupling this slot exists to break.
    return config.AI_TRAIN_COMPATIBLE_API_KEY && config.AI_TRAIN_COMPATIBLE_BASE_URL
      ? { apiKey: config.AI_TRAIN_COMPATIBLE_API_KEY, baseUrl: config.AI_TRAIN_COMPATIBLE_BASE_URL }
      : null;
  }
  const apiKey = config.AI_OPENAI_COMPATIBLE_API_KEY ??
    (config.AI_OPENAI_COMPATIBLE_BASE_URL === 'https://api.openai.com/v1' ? config.AI_OPENAI_API_KEY : undefined);
  return apiKey ? { apiKey, baseUrl: config.AI_OPENAI_COMPATIBLE_BASE_URL } : null;
}

/**
 * E13: which slot actually served the Train turn, for `usage_events.metadata.credentialSlot`.
 *
 * `ai_provider` stores the *adapter* id, which reads `openai-compatible` whether the endpoint is
 * OpenAI or OpenRouter — that is exactly why the 2026-08-04 re-engining of live calls left no trace.
 * Written on resolution, so it costs one Map entry and no extra query.
 */
const trainSlotSources = createTtlCache<string, 'train' | 'shared'>(5 * 60_000);

export function trainCredentialSlot(tenantId: string): 'train' | 'shared' | undefined {
  return trainSlotSources.get(tenantId);
}

// The shared platform key, read from the dedicated `platform` tenant's stored credential
// (encrypted at rest like any tenant key — no secret ever lives in the gateway env or on
// disk). Managed via the super-admin Keys modal on that tenant.
async function platformTenantCredentials(provider: AiCredentialProviderId): Promise<AiProviderCredentials | null> {
  let data: { api_key_enc: string; base_url: string | null } | null;
  try {
    data = await getDb()
      .selectFrom('tenant_ai_provider_credentials')
      .select(['api_key_enc', 'base_url'])
      .where('tenant_id', '=', PLATFORM_TENANT_ID)
      .where('provider', '=', provider)
      .executeTakeFirst() ?? null;
  } catch (error) {
    logger.error({ err: error, provider }, 'platform tenant credential lookup failed');
    return null;
  }
  if (!data?.api_key_enc) return null;
  try {
    return { apiKey: decrypt(data.api_key_enc), ...(data.base_url ? { baseUrl: data.base_url } : {}) };
  } catch {
    logger.warn({ provider }, 'failed to decrypt platform tenant AI credential');
    return null;
  }
}

// Shared platform fallback: prefer the `platform` tenant's stored key, then the optional
// env key (intentionally unset in prod). Used only for tenants a super-admin opted in.
async function platformCredentials(provider: AiCredentialProviderId): Promise<AiProviderCredentials | null> {
  return (await platformTenantCredentials(provider)) ?? envPlatformCredentials(provider);
}

// Whether a shared platform key exists at all (platform-tenant-stored or env) — used by the
// key-status endpoint so the admin badge shows `platform` only when it will actually resolve.
export async function platformKeyAvailable(provider: AiCredentialProviderId): Promise<boolean> {
  return (await platformCredentials(provider)) !== null;
}

// Whether a super-admin has opted this tenant into using the shared platform key
// as a fallback when it has no key of its own (settings.features.usePlatformAiKey).
async function tenantAllowsPlatformKey(tenantId: string): Promise<boolean> {
  let data;
  try {
    data = await getDb()
      .selectFrom('tenants')
      .select('settings')
      .where('id', '=', tenantId)
      .executeTakeFirst() ?? null;
  } catch (error) {
    logger.error({ err: error }, 'tenant platform-key flag lookup failed');
    return false;
  }
  return data?.settings?.features?.usePlatformAiKey === true;
}

export async function resolveProviderCredentials(tenantId: string, provider: AiProviderId): Promise<AiProviderCredentials> {
  // The mock adapter authenticates against nothing, and no credential row may
  // name it — `tenant_ai_provider_credentials.provider` has a CHECK that
  // excludes it. Short-circuiting here also keeps the local loop working for a
  // tenant that never opted into the platform key.
  if (provider === 'mock') return { apiKey: 'mock' };

  const cacheKey = `${tenantId}:${provider}`;
  const cached = cache.get(cacheKey);
  if (cached) return cached;

  let data: CredentialRow | null;
  try {
    data = await getDb()
      .selectFrom('tenant_ai_provider_credentials')
      .select(['provider', 'api_key_enc', 'base_url'])
      .where('tenant_id', '=', tenantId)
      .where('provider', '=', provider)
      .executeTakeFirst() ?? null;
  } catch (error) {
    logger.error({ err: error, provider }, 'tenant AI provider credential lookup failed');
    throw error;
  }

  let credentials: AiProviderCredentials | null = null;
  let source: 'tenant' | 'platform-tenant' | 'env' | null = null;
  if (data?.api_key_enc) {
    try {
      credentials = { apiKey: decrypt(data.api_key_enc), ...(data.base_url ? { baseUrl: data.base_url } : {}) };
      source = 'tenant';
    } catch {
      logger.warn({ provider, tenantId }, 'failed to decrypt tenant AI provider credential');
    }
  }
  if (!credentials && (await tenantAllowsPlatformKey(tenantId))) {
    credentials = await platformTenantCredentials(provider);
    source = 'platform-tenant';
    if (!credentials) {
      credentials = envPlatformCredentials(provider);
      source = 'env';
    }
  }
  // E13: an unconfigured Train slot inherits the shared text credential, so adding the slot changed
  // nothing for anyone who has not filled it in. This is the line that makes the feature opt-in.
  if (!credentials && provider === 'openai-compatible-train') {
    const inherited = await resolveProviderCredentials(tenantId, 'openai-compatible');
    trainSlotSources.set(tenantId, 'shared');
    cache.set(cacheKey, inherited);
    return inherited;
  }
  if (!credentials) {
    throw new AiProviderError('AI_PROVIDER_NOT_CONFIGURED', `No ${provider} credential is configured for this tenant.`, provider);
  }
  if (provider === 'openai-compatible-train') trainSlotSources.set(tenantId, 'train');
  // E8: defensive trim covering all three sources at once. The write path normalizes too, but rows
  // stored before that fix — and any key set outside this app — would still carry stray whitespace,
  // which makes an illegal HTTP header value and takes the provider down silently.
  credentials = { ...credentials, apiKey: credentials.apiKey.trim() };
  logger.info({ tenantId, provider, source }, 'AI provider credentials resolved');
  cache.set(cacheKey, credentials);
  return credentials;
}

export function invalidateProviderCredentials(tenantId: string): void {
  cache.delete(`${tenantId}:openai`);
  cache.delete(`${tenantId}:openai-compatible`);
  // E13: must be dropped alongside the shared slot — an inherited credential is cached under this key
  // too, so leaving it would keep serving the old endpoint after a Train key is pasted.
  cache.delete(`${tenantId}:openai-compatible-train`);
  cache.delete(`${tenantId}:cartesia`);
  cache.delete(`${tenantId}:deepgram`);
  trainSlotSources.delete(tenantId);
}
