import { getDb } from '../lib/db.js';
import { decrypt } from './encryption.js';
import { logger } from '../lib/logger.js';
import { createAppError } from '../types/index.js';
import type {
  ApolloLeadCandidate,
  ApolloSearchFilters,
  ApolloSearchResult,
} from '../types/index.js';

const APOLLO_BASE_URL = 'https://api.apollo.io';
const REQUEST_TIMEOUT_MS = 15_000;

/**
 * Resolve a tenant's Apollo API key. Per-tenant only — unlike AI providers there
 * is no platform env fallback; a missing key is an expected, actionable error.
 */
export async function resolveApolloKey(tenantId: string): Promise<string> {
  let enc: string | null | undefined;
  try {
    const row = await getDb()
      .selectFrom('tenant_ai_keys')
      .select('apollo_key_enc')
      .where('tenant_id', '=', tenantId)
      .executeTakeFirst();
    enc = row?.apollo_key_enc;
  } catch (error) {
    logger.error({ err: error }, 'tenant_ai_keys lookup failed (apollo)');
  }

  if (enc) {
    try {
      return decrypt(enc);
    } catch {
      logger.warn({ tenantId }, 'failed to decrypt apollo key');
    }
  }

  throw createAppError(
    'APOLLO_KEY_MISSING',
    'No Apollo API key configured for this tenant. Add one in Admin → AI keys to import leads from Apollo.',
    400,
  );
}

interface ApolloPerson {
  id?: string;
  name?: string;
  first_name?: string;
  last_name?: string;
  title?: string;
  linkedin_url?: string;
  city?: string;
  state?: string;
  country?: string;
  organization?: {
    name?: string;
    primary_domain?: string;
    website_url?: string;
  } | null;
}

function normalizePerson(p: ApolloPerson): ApolloLeadCandidate {
  const location = [p.city, p.state, p.country].filter(Boolean).join(', ') || null;
  const fullName = p.name || [p.first_name, p.last_name].filter(Boolean).join(' ') || null;
  return {
    apolloPersonId: p.id ?? null,
    fullName,
    title: p.title ?? null,
    company: p.organization?.name ?? null,
    companyDomain: p.organization?.primary_domain ?? null,
    linkedinUrl: p.linkedin_url ?? null,
    location,
  };
}

/**
 * Search people in Apollo by ICP-style filters.
 * Uses POST /v1/mixed_people/search. Consumes Apollo credits on the tenant's plan.
 */
export async function searchPeople(
  apiKey: string,
  filters: ApolloSearchFilters,
): Promise<ApolloSearchResult> {
  const perPage = Math.min(Math.max(filters.perPage ?? 25, 1), 100);
  const page = Math.max(filters.page ?? 1, 1);

  const body: Record<string, unknown> = { page, per_page: perPage };
  if (filters.titles?.length) body.person_titles = filters.titles;
  if (filters.locations?.length) body.person_locations = filters.locations;
  if (filters.domains?.length) body.q_organization_domains = filters.domains.join('\n');
  if (filters.industries?.length) body.q_keywords = filters.industries.join(' ');
  if (filters.companySizes?.length) body.organization_num_employees_ranges = filters.companySizes;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  let res: Response;
  try {
    res = await fetch(`${APOLLO_BASE_URL}/v1/mixed_people/search`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-Api-Key': apiKey,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (err) {
    clearTimeout(timeout);
    if (err instanceof Error && err.name === 'AbortError') {
      throw createAppError('APOLLO_TIMEOUT', 'Apollo search timed out. Please try again.', 504);
    }
    throw createAppError('APOLLO_UNREACHABLE', 'Could not reach Apollo. Please try again.', 502);
  } finally {
    clearTimeout(timeout);
  }

  if (res.status === 401 || res.status === 403) {
    throw createAppError(
      'APOLLO_FORBIDDEN',
      'Apollo rejected the request. Check that the API key is valid and your plan allows people search (some endpoints require a master key).',
      403,
    );
  }
  if (res.status === 429) {
    const retryAfter = Number(res.headers.get('retry-after')) || 60;
    const err = createAppError('APOLLO_RATE_LIMIT', 'Apollo rate limit reached. Please retry shortly.', 429);
    (err as unknown as { retryAfter: number }).retryAfter = retryAfter;
    throw err;
  }
  if (!res.ok) {
    logger.error({ status: res.status }, 'apollo search failed');
    throw createAppError('APOLLO_ERROR', `Apollo search failed (${res.status}).`, 502);
  }

  const json = (await res.json()) as {
    people?: ApolloPerson[];
    pagination?: { page?: number; per_page?: number; total_entries?: number; total_pages?: number };
  };

  const leads = (json.people ?? []).map(normalizePerson);
  return {
    leads,
    page: json.pagination?.page ?? page,
    perPage: json.pagination?.per_page ?? perPage,
    totalEntries: json.pagination?.total_entries ?? leads.length,
    totalPages: json.pagination?.total_pages ?? 1,
  };
}
