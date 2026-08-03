import { afterEach, expect, test } from 'bun:test';
import {
  enrichOrganization,
  matchPersonByLinkedIn,
  searchCompaniesByName,
} from '../src/services/apollo.service.js';
import {
  buildProfileContextBlock,
  classifyLinkedInUrl,
  selectCompanyByLinkedIn,
} from '../src/services/prospect-profile.service.js';
import type { ProspectProfile } from '../src/types/index.js';

/**
 * LinkedIn cannot be fetched directly (robots.txt disallows /in/, logged-out requests
 * hit an auth wall), so research resolves the URL through Apollo. These tests pin the
 * two things that decide whether that is safe: the URL never resolves to the wrong
 * entity, and provider facts never reach the model looking like sourced evidence.
 *
 * DB-free by design — the cache read/write lives behind enrichProspect and belongs in
 * a script, not here.
 */

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

function stubFetch(handler: (url: string, init: RequestInit | undefined) => Response) {
  const calls: { url: string; body: unknown }[] = [];
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input.toString();
    calls.push({ url, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    return handler(url, init);
  }) as typeof fetch;
  return calls;
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

test('classifyLinkedInUrl separates person, company and everything else', () => {
  expect(classifyLinkedInUrl('https://www.linkedin.com/in/jane-doe').kind).toBe('person');
  expect(classifyLinkedInUrl('https://linkedin.com/company/acme').kind).toBe('company');
  expect(classifyLinkedInUrl('https://linkedin.com/school/mit').kind).toBe('company');
  expect(classifyLinkedInUrl('https://acme.com/team/jane').kind).toBe('none');
  expect(classifyLinkedInUrl('https://notlinkedin.com/in/jane').kind).toBe('none');
  // The feed is not a profile, and neither is the bare domain.
  expect(classifyLinkedInUrl('https://linkedin.com/feed').kind).toBe('none');
  expect(classifyLinkedInUrl('https://linkedin.com').kind).toBe('none');
  expect(classifyLinkedInUrl('not a url').kind).toBe('none');
  expect(classifyLinkedInUrl('javascript:alert(1)').kind).toBe('none');
});

test('one profile has one cache key across www, country subdomains, query and trailing slash', () => {
  const forms = [
    'https://www.linkedin.com/in/jane-doe',
    'https://linkedin.com/in/jane-doe/',
    'https://de.linkedin.com/in/jane-doe',
    'https://www.linkedin.com/in/Jane-Doe?utm_source=apollo&trk=x',
    'http://linkedin.com/in/jane-doe#about',
  ];
  const keys = new Set(forms.map((f) => classifyLinkedInUrl(f).normalized));
  expect([...keys]).toEqual(['linkedin.com/in/jane-doe']);
  expect(classifyLinkedInUrl(forms[0]!).slug).toBe('jane-doe');
});

test('a company search hit is accepted only when its own LinkedIn URL was the one submitted', () => {
  const namesake = {
    name: 'Acme Inc (Ohio)',
    domain: 'acme-ohio.com',
    linkedinUrl: 'https://www.linkedin.com/company/acme-ohio',
    industry: null,
    employeeCount: null,
    foundedYear: null,
    location: null,
    description: null,
    keywords: [],
  };
  const target = { ...namesake, name: 'Acme', domain: 'acme.com', linkedinUrl: 'https://de.linkedin.com/company/acme/' };

  expect(selectCompanyByLinkedIn([namesake, target], 'linkedin.com/company/acme')?.name).toBe('Acme');
  // Only the namesake came back: no profile beats the wrong profile.
  expect(selectCompanyByLinkedIn([namesake], 'linkedin.com/company/acme')).toBeNull();
  expect(selectCompanyByLinkedIn([], 'linkedin.com/company/acme')).toBeNull();
});

test('matchPersonByLinkedIn maps Apollo fields and never asks for personal contact data', async () => {
  const calls = stubFetch(() =>
    jsonResponse({
      person: {
        name: 'Jane Doe',
        title: 'VP Sales',
        headline: 'Scaling revenue teams',
        seniority: 'vp',
        departments: ['sales'],
        city: 'Berlin',
        country: 'Germany',
        linkedin_url: 'https://linkedin.com/in/jane-doe',
        organization: { name: 'Acme', primary_domain: 'acme.com' },
        employment_history: [
          { title: 'VP Sales', organization_name: 'Acme', start_date: '2023-04-01', current: true },
          { title: 'Director', organization_name: 'Globex', start_date: '2019-01-01', end_date: '2023-03-01', current: false },
        ],
      },
    }),
  );

  const result = await matchPersonByLinkedIn('key', 'https://linkedin.com/in/jane-doe');

  expect(calls[0]?.url).toBe('https://api.apollo.io/v1/people/match');
  expect(calls[0]?.body).toEqual({ linkedin_url: 'https://linkedin.com/in/jane-doe' });
  // Revealing emails/phones costs extra credits and would put personal contact data in a prompt.
  expect(JSON.stringify(calls[0]?.body)).not.toContain('reveal');
  expect(result?.organizationDomain).toBe('acme.com');
  expect(result?.person.fullName).toBe('Jane Doe');
  expect(result?.person.location).toBe('Berlin, Germany');
  expect(result?.person.employmentHistory).toHaveLength(2);
  expect(result?.person.employmentHistory[0]?.current).toBe(true);
});

test('an unknown prospect is a null result, not an error', async () => {
  stubFetch(() => jsonResponse({ person: null }));
  expect(await matchPersonByLinkedIn('key', 'https://linkedin.com/in/nobody')).toBeNull();

  stubFetch(() => jsonResponse({ organization: null }));
  expect(await enrichOrganization('key', 'nowhere.example')).toBeNull();

  stubFetch(() => jsonResponse({}));
  expect(await searchCompaniesByName('key', 'Nobody Ltd')).toEqual([]);
});

test('Apollo rejections surface as typed errors so enrichProspect can swallow them', async () => {
  stubFetch(() => jsonResponse({ error: 'forbidden' }, 403));
  expect(matchPersonByLinkedIn('key', 'https://linkedin.com/in/jane-doe')).rejects.toMatchObject({
    code: 'APOLLO_FORBIDDEN',
  });

  stubFetch(() => jsonResponse({ error: 'slow down' }, 429));
  expect(enrichOrganization('key', 'acme.com')).rejects.toMatchObject({ code: 'APOLLO_RATE_LIMIT' });

  stubFetch(() => jsonResponse({ error: 'boom' }, 500));
  expect(searchCompaniesByName('key', 'Acme')).rejects.toMatchObject({ code: 'APOLLO_ERROR' });
});

test('enrichOrganization encodes the domain into the query string', async () => {
  const calls = stubFetch(() => jsonResponse({ organization: { name: 'Acme', primary_domain: 'acme.com' } }));
  const org = await enrichOrganization('key', 'acme.com');

  expect(calls[0]?.url).toBe('https://api.apollo.io/v1/organizations/enrich?domain=acme.com');
  expect(org?.name).toBe('Acme');
});

const profile: ProspectProfile = {
  kind: 'person',
  provider: 'apollo',
  linkedinUrl: 'linkedin.com/in/jane-doe',
  person: {
    fullName: 'Jane Doe',
    title: 'VP Sales',
    headline: null,
    seniority: 'vp',
    departments: [],
    location: null,
    linkedinUrl: 'https://linkedin.com/in/jane-doe',
    employmentHistory: [
      { title: 'VP Sales', organization: 'Acme', startDate: '2023-04-01', endDate: null, current: true },
      { title: 'Director', organization: 'Globex', startDate: '2019-01-01', endDate: '2023-03-01', current: false },
    ],
  },
  organization: {
    name: 'Acme',
    domain: 'acme.com',
    linkedinUrl: null,
    industry: 'software',
    employeeCount: 320,
    foundedYear: null,
    location: null,
    description: null,
    keywords: [],
  },
  fetchedAt: '2026-08-03T00:00:00.000Z',
};

test('the prompt block carries the provenance warning and omits missing fields', () => {
  const block = buildProfileContextBlock(profile);

  expect(block).toContain('licensed B2B data provider, not web-sourced');
  expect(block).toContain('Do not cite them as');
  expect(block).toContain('Name: Jane Doe | Title: VP Sales | Seniority: vp');
  expect(block).toContain('Current role: VP Sales at Acme (2023-04 – present)');
  expect(block).toContain('Previous roles: Director at Globex (2019-01 – 2023-03)');
  expect(block).toContain('Company: Acme | Domain: acme.com | Industry: software | Employees: 320');
  // Absent fields leave no dangling label — the failure mode that makes prompts read as broken.
  expect(block).not.toContain('Headline:');
  expect(block).not.toContain('Location:');
  expect(block).not.toContain('Founded:');
  expect(block).not.toMatch(/: *\|/);
  expect(block).not.toMatch(/^\w[\w ]*: *$/m);
});

test('a company-only profile renders without a person section', () => {
  const block = buildProfileContextBlock({ ...profile, kind: 'company', person: null });

  expect(block).toContain('Company: Acme');
  expect(block).not.toContain('Current role');
  expect(block).not.toContain('Name:');
});
