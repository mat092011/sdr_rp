import { config } from '../../config.js';
import { supabaseAdmin } from '../../lib/supabase.js';
import { logger } from '../../lib/logger.js';
import { createTtlCache } from '../../lib/cache.js';
import { decrypt } from '../encryption.js';
import type { AiProviderCredentials, AiProviderId } from './contracts.js';
import { AiProviderError } from './contracts.js';

interface CredentialRow {
  provider: AiProviderId;
  api_key_enc: string;
  base_url: string | null;
}

const cache = createTtlCache<string, AiProviderCredentials>(5 * 60_000);

function platformCredentials(provider: AiProviderId): AiProviderCredentials | null {
  if (provider === 'openai') {
    return config.AI_OPENAI_API_KEY ? { apiKey: config.AI_OPENAI_API_KEY } : null;
  }
  const apiKey = config.AI_OPENAI_COMPATIBLE_API_KEY ??
    (config.AI_OPENAI_COMPATIBLE_BASE_URL === 'https://api.openai.com/v1' ? config.AI_OPENAI_API_KEY : undefined);
  return apiKey ? { apiKey, baseUrl: config.AI_OPENAI_COMPATIBLE_BASE_URL } : null;
}

// Whether a super-admin has opted this tenant into using the shared platform key
// as a fallback when it has no key of its own (settings.features.usePlatformAiKey).
async function tenantAllowsPlatformKey(tenantId: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin
    .from('tenants')
    .select('settings')
    .eq('id', tenantId)
    .maybeSingle<{ settings: { features?: Record<string, boolean> } | null }>();
  if (error) {
    logger.error({ err: error }, 'tenant platform-key flag lookup failed');
    return false;
  }
  return data?.settings?.features?.usePlatformAiKey === true;
}

export async function resolveProviderCredentials(tenantId: string, provider: AiProviderId): Promise<AiProviderCredentials> {
  const cacheKey = `${tenantId}:${provider}`;
  const cached = cache.get(cacheKey);
  if (cached) return cached;

  const { data, error } = await supabaseAdmin
    .from('tenant_ai_provider_credentials')
    .select('provider, api_key_enc, base_url')
    .eq('tenant_id', tenantId)
    .eq('provider', provider)
    .maybeSingle<CredentialRow>();
  if (error) {
    logger.error({ err: error, provider }, 'tenant AI provider credential lookup failed');
    throw error;
  }

  let credentials: AiProviderCredentials | null = null;
  if (data?.api_key_enc) {
    try {
      credentials = { apiKey: decrypt(data.api_key_enc), ...(data.base_url ? { baseUrl: data.base_url } : {}) };
    } catch {
      logger.warn({ provider }, 'failed to decrypt tenant AI provider credential');
    }
  }
  if (!credentials && (await tenantAllowsPlatformKey(tenantId))) {
    credentials = platformCredentials(provider);
  }
  if (!credentials) {
    throw new AiProviderError('AI_PROVIDER_NOT_CONFIGURED', `No ${provider} credential is configured for this tenant.`, provider);
  }
  cache.set(cacheKey, credentials);
  return credentials;
}

export function invalidateProviderCredentials(tenantId: string): void {
  cache.delete(`${tenantId}:openai`);
  cache.delete(`${tenantId}:openai-compatible`);
}
