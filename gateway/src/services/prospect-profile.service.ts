import { getDb, json } from '../lib/db.js';
import { logger } from '../lib/logger.js';
import {
  enrichOrganization,
  matchPersonByLinkedIn,
  resolveApolloKey,
  searchCompaniesByName,
} from './apollo.service.js';
import type {
  ProspectOrganization,
  ProspectPerson,
  ProspectProfile,
  ProspectRole,
} from '../types/index.js';

/**
 * Total wall-clock allowance for enriching one prospect, across both Apollo calls.
 * /ai/research already runs a web search and a liveness sweep; enrichment is an
 * addition to that path, so it gets a hard budget and degrades to whatever it has.
 */
const PROFILE_ENRICH_BUDGET_MS = 6000;

/**
 * How long a cached profile is reused. Titles and headcounts move slowly, and every
 * miss spends one of the tenant's own Apollo credits, so the cache is a cost control
 * first and a latency one second.
 */
const PROFILE_CACHE_DAYS = 30;

export type LinkedInUrlKind = 'person' | 'company' | 'none';

export interface LinkedInUrlInfo {
  kind: LinkedInUrlKind;
  /** The profile/company slug, or '' when kind is 'none'. */
  slug: string;
  /** Host + path, lowercased, no protocol/query/hash/trailing slash. The cache key. */
  normalized: string;
}

/**
 * Classify a submitted prospect URL as a LinkedIn person profile, a LinkedIn company
 * page, or neither, and reduce it to one stable cache key.
 *
 * Separate from `normalizeUrl` in routes/ai/research.ts: that one exists to match
 * model-written URLs against web-search citations and validates neither host nor path.
 * Country subdomains (de.linkedin.com/in/…) and `www.` are the same profile, and
 * Apollo import URLs arrive with tracking query strings.
 */
export function classifyLinkedInUrl(raw: string): LinkedInUrlInfo {
  const none: LinkedInUrlInfo = { kind: 'none', slug: '', normalized: '' };

  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return none;
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return none;

  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  if (host !== 'linkedin.com' && !host.endsWith('.linkedin.com')) return none;

  const path = u.pathname.replace(/\/+$/, '').toLowerCase();
  const person = /^\/in\/([^/]+)$/.exec(path);
  const company = /^\/(?:company|school|showcase)\/([^/]+)$/.exec(path);

  const match = person ?? company;
  if (!match?.[1]) return none;

  return {
    kind: person ? 'person' : 'company',
    slug: decodeURIComponent(match[1]),
    // linkedin.com, never the country subdomain: de.linkedin.com/in/x and
    // linkedin.com/in/x are one profile and must share a cache row.
    normalized: `linkedin.com${path}`,
  };
}

/**
 * Pick the searched company whose own LinkedIn URL is the one that was submitted.
 * Apollo cannot look a company up by LinkedIn URL, so a name search is the only way
 * in — and a name search returns namesakes. Returning null beats returning the wrong
 * company, the same rule research_system imposes on the model.
 */
export function selectCompanyByLinkedIn(
  candidates: ProspectOrganization[],
  normalizedUrl: string,
): ProspectOrganization | null {
  return (
    candidates.find(
      (c) => c.linkedinUrl && classifyLinkedInUrl(c.linkedinUrl).normalized === normalizedUrl,
    ) ?? null
  );
}

async function readCache(tenantId: string, normalizedUrl: string): Promise<ProspectProfile | null> {
  const since = new Date(Date.now() - PROFILE_CACHE_DAYS * 24 * 60 * 60 * 1000);

  const row = await getDb()
    .selectFrom('prospect_profiles')
    .selectAll()
    .where('tenant_id', '=', tenantId)
    .where('linkedin_url', '=', normalizedUrl)
    .where('fetched_at', '>=', since)
    .executeTakeFirst();

  if (!row) return null;

  return {
    kind: row.kind,
    provider: 'apollo',
    linkedinUrl: row.linkedin_url,
    person: row.person,
    organization: row.organization,
    fetchedAt: row.fetched_at.toISOString(),
  };
}

async function writeCache(tenantId: string, profile: ProspectProfile): Promise<void> {
  const values = {
    kind: profile.kind,
    provider: profile.provider,
    person: profile.person ? json<ProspectPerson>(profile.person) : null,
    organization: profile.organization ? json<ProspectOrganization>(profile.organization) : null,
    fetched_at: new Date(profile.fetchedAt),
  };

  await getDb()
    .insertInto('prospect_profiles')
    .values({ tenant_id: tenantId, linkedin_url: profile.linkedinUrl, ...values })
    .onConflict((oc) => oc.columns(['tenant_id', 'linkedin_url']).doUpdateSet(values))
    .execute();
}

/**
 * Resolve public professional facts for a LinkedIn URL through Apollo.
 *
 * linkedin.com is never fetched directly: its robots.txt disallows /in/ and
 * logged-out requests hit an auth wall, so the URL on its own tells the research
 * model nothing. Apollo is a licensed provider the tenant already pays for.
 *
 * Returns null — never throws — for every failure mode (no key, no match, 403,
 * rate limit, timeout, non-LinkedIn URL). Research must complete without it.
 */
export async function enrichProspect(
  tenantId: string,
  prospectUrl: string,
  companyName: string,
): Promise<ProspectProfile | null> {
  const info = classifyLinkedInUrl(prospectUrl);
  if (info.kind === 'none') return null;

  try {
    const cached = await readCache(tenantId, info.normalized);
    if (cached) return cached;

    const apiKey = await resolveApolloKey(tenantId);
    const deadline = Date.now() + PROFILE_ENRICH_BUDGET_MS;
    const remaining = () => deadline - Date.now();

    let person: ProspectPerson | null = null;
    let organization: ProspectOrganization | null = null;

    if (info.kind === 'person') {
      const matched = await matchPersonByLinkedIn(apiKey, prospectUrl, remaining());
      if (!matched) return null;
      person = matched.person;
      if (matched.organizationDomain && remaining() > 0) {
        organization = await enrichOrganization(apiKey, matched.organizationDomain, remaining());
      }
    } else {
      // Apollo cannot look a company up by its LinkedIn URL, so search by the
      // submitted company name and accept a candidate only when its own LinkedIn
      // URL is the one that was submitted. A namesake is worse than no profile.
      if (!companyName.trim()) return null;
      const candidates = await searchCompaniesByName(apiKey, companyName, remaining());
      const hit = selectCompanyByLinkedIn(candidates, info.normalized);
      if (!hit) return null;
      organization =
        hit.domain && remaining() > 0
          ? (await enrichOrganization(apiKey, hit.domain, remaining())) ?? hit
          : hit;
    }

    const profile: ProspectProfile = {
      kind: info.kind,
      provider: 'apollo',
      linkedinUrl: info.normalized,
      person,
      organization,
      fetchedAt: new Date().toISOString(),
    };

    try {
      await writeCache(tenantId, profile);
    } catch (err) {
      // A cache miss next time costs a credit; a failed research costs the user.
      logger.error({ err, tenantId }, 'failed to cache prospect profile');
    }

    return profile;
  } catch (err) {
    logger.warn({ err, tenantId, kind: info.kind }, 'prospect profile enrichment failed');
    return null;
  }
}

function tenure(role: ProspectRole): string {
  const from = role.startDate ? role.startDate.slice(0, 7) : null;
  const to = role.current ? 'present' : role.endDate ? role.endDate.slice(0, 7) : null;
  if (!from) return '';
  return to ? `${from} – ${to}` : `since ${from}`;
}

function labelled(pairs: [string, string | number | null | undefined][]): string {
  return pairs
    .filter(([, value]) => value !== null && value !== undefined && String(value).trim() !== '')
    .map(([label, value]) => `${label}: ${value}`)
    .join(' | ');
}

/**
 * Render a profile as the block appended to the research prompt's `{{context}}`.
 *
 * The provenance lines are not decoration: research_system treats what it is given
 * as citable evidence, and these facts came from a data provider rather than a page
 * the model opened. Without them the model reports a job title as a sourced signal.
 */
export function buildProfileContextBlock(profile: ProspectProfile): string {
  const lines: string[] = [
    '',
    'Verified prospect profile (licensed B2B data provider, not web-sourced):',
  ];

  const p = profile.person;
  if (p) {
    const head = labelled([
      ['Name', p.fullName],
      ['Title', p.title],
      ['Seniority', p.seniority],
      ['Department', p.departments.join(', ')],
      ['Location', p.location],
    ]);
    if (head) lines.push(head);
    if (p.headline) lines.push(`Headline: ${p.headline}`);

    const current = p.employmentHistory.find((r) => r.current);
    if (current) {
      const span = tenure(current);
      lines.push(
        `Current role: ${[current.title, current.organization].filter(Boolean).join(' at ')}${span ? ` (${span})` : ''}`,
      );
    }
    const past = p.employmentHistory
      .filter((r) => !r.current)
      .slice(0, 4)
      .map((r) => {
        const span = tenure(r);
        return `${[r.title, r.organization].filter(Boolean).join(' at ')}${span ? ` (${span})` : ''}`;
      });
    if (past.length) lines.push(`Previous roles: ${past.join('; ')}`);
  }

  const o = profile.organization;
  if (o) {
    const org = labelled([
      ['Company', o.name],
      ['Domain', o.domain],
      ['Industry', o.industry],
      ['Employees', o.employeeCount],
      ['HQ', o.location],
      ['Founded', o.foundedYear],
    ]);
    if (org) lines.push(org);
    if (o.description) lines.push(`Company description: ${o.description}`);
  }

  lines.push(
    'Use these facts to resolve the exact target entity and the buyer role. Do not cite them as',
    'sources and do not report them as signals — they are context, not events.',
  );

  return lines.join('\n');
}
