import { getDb } from '../lib/db.js';
import { decrypt } from './encryption.js';
import { logger } from '../lib/logger.js';
import { createAppError } from '../types/index.js';
import type {
  ApolloLeadCandidate,
  ApolloSearchFilters,
  ApolloSearchResult,
  ProspectOrganization,
  ProspectPerson,
  ProspectRole,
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
 * One Apollo call, with the shared timeout and error mapping. `timeoutMs` is a
 * parameter because the research hot path cannot afford the 15 s search budget.
 * Every endpoint here consumes Apollo credits on the tenant's plan.
 */
async function apolloRequest<T>(
  apiKey: string,
  path: string,
  init: { method: 'GET' | 'POST'; body?: Record<string, unknown> },
  timeoutMs: number = REQUEST_TIMEOUT_MS,
): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  let res: Response;
  try {
    res = await fetch(`${APOLLO_BASE_URL}${path}`, {
      method: init.method,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-Api-Key': apiKey,
      },
      ...(init.body ? { body: JSON.stringify(init.body) } : {}),
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw createAppError('APOLLO_TIMEOUT', 'Apollo request timed out. Please try again.', 504);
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
    logger.error({ status: res.status, path }, 'apollo request failed');
    throw createAppError('APOLLO_ERROR', `Apollo request failed (${res.status}).`, 502);
  }

  return (await res.json()) as T;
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

  const json = await apolloRequest<{
    people?: ApolloPerson[];
    pagination?: { page?: number; per_page?: number; total_entries?: number; total_pages?: number };
  }>(apiKey, '/v1/mixed_people/search', { method: 'POST', body });

  const leads = (json.people ?? []).map(normalizePerson);
  return {
    leads,
    page: json.pagination?.page ?? page,
    perPage: json.pagination?.per_page ?? perPage,
    totalEntries: json.pagination?.total_entries ?? leads.length,
    totalPages: json.pagination?.total_pages ?? 1,
  };
}

// ─── Profile enrichment (POST /ai/research) ─────────────────────────────────

interface ApolloEmployment {
  title?: string | null;
  organization_name?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  current?: boolean | null;
}

interface ApolloProfilePerson extends ApolloPerson {
  headline?: string | null;
  seniority?: string | null;
  departments?: string[] | null;
  employment_history?: ApolloEmployment[] | null;
}

interface ApolloOrganization {
  name?: string | null;
  primary_domain?: string | null;
  website_url?: string | null;
  linkedin_url?: string | null;
  industry?: string | null;
  estimated_num_employees?: number | null;
  founded_year?: number | null;
  short_description?: string | null;
  keywords?: string[] | null;
  city?: string | null;
  state?: string | null;
  country?: string | null;
}

function toProspectRole(e: ApolloEmployment): ProspectRole {
  return {
    title: e.title ?? null,
    organization: e.organization_name ?? null,
    startDate: e.start_date ?? null,
    endDate: e.end_date ?? null,
    current: e.current === true,
  };
}

function toProspectPerson(p: ApolloProfilePerson): ProspectPerson {
  return {
    fullName: p.name || [p.first_name, p.last_name].filter(Boolean).join(' ') || null,
    title: p.title ?? null,
    headline: p.headline ?? null,
    seniority: p.seniority ?? null,
    departments: p.departments ?? [],
    location: [p.city, p.state, p.country].filter(Boolean).join(', ') || null,
    linkedinUrl: p.linkedin_url ?? null,
    employmentHistory: (p.employment_history ?? []).map(toProspectRole),
  };
}

function toProspectOrganization(o: ApolloOrganization): ProspectOrganization {
  return {
    name: o.name ?? null,
    domain: o.primary_domain ?? null,
    linkedinUrl: o.linkedin_url ?? null,
    industry: o.industry ?? null,
    employeeCount: o.estimated_num_employees ?? null,
    foundedYear: o.founded_year ?? null,
    location: [o.city, o.state, o.country].filter(Boolean).join(', ') || null,
    description: o.short_description ?? null,
    keywords: o.keywords ?? [],
  };
}

/**
 * Resolve a person from their LinkedIn profile URL. Returns null when Apollo has
 * no match — an unknown prospect is a normal outcome, not an error.
 *
 * Deliberately never sends `reveal_personal_emails` / `reveal_phone_number`: they
 * cost extra credits and would put personal contact data into an AI prompt.
 */
export async function matchPersonByLinkedIn(
  apiKey: string,
  linkedinUrl: string,
  timeoutMs?: number,
): Promise<{ person: ProspectPerson; organizationDomain: string | null } | null> {
  const json = await apolloRequest<{ person?: ApolloProfilePerson | null }>(
    apiKey,
    '/v1/people/match',
    { method: 'POST', body: { linkedin_url: linkedinUrl } },
    timeoutMs,
  );

  if (!json.person) return null;
  return {
    person: toProspectPerson(json.person),
    organizationDomain: json.person.organization?.primary_domain ?? null,
  };
}

/** Company facts for a domain. Null when Apollo does not know the domain. */
export async function enrichOrganization(
  apiKey: string,
  domain: string,
  timeoutMs?: number,
): Promise<ProspectOrganization | null> {
  const json = await apolloRequest<{ organization?: ApolloOrganization | null }>(
    apiKey,
    `/v1/organizations/enrich?domain=${encodeURIComponent(domain)}`,
    { method: 'GET' },
    timeoutMs,
  );

  return json.organization ? toProspectOrganization(json.organization) : null;
}

/**
 * Companies matching a name. Apollo has no lookup by LinkedIn company URL, so the
 * caller searches by name and keeps only a candidate whose own `linkedin_url`
 * matches the one submitted — the same "never pick a likely namesake" rule the
 * research prompt imposes on the model.
 */
export async function searchCompaniesByName(
  apiKey: string,
  name: string,
  timeoutMs?: number,
): Promise<ProspectOrganization[]> {
  const json = await apolloRequest<{
    organizations?: ApolloOrganization[];
    accounts?: ApolloOrganization[];
  }>(
    apiKey,
    '/v1/mixed_companies/search',
    { method: 'POST', body: { q_organization_name: name, per_page: 5 } },
    timeoutMs,
  );

  return [...(json.organizations ?? []), ...(json.accounts ?? [])].map(toProspectOrganization);
}
