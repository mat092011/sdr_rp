import { describe, expect, it } from 'bun:test';
import { PUBLIC_DEMO_ROUTES, requestPath } from '../src/plugins/auth.plugin.js';

/**
 * Two public routes let a stranger create an account. Everything that keeps that
 * from being a hole is in auth.plugin.ts, and none of it is exercised by any other
 * test — so it is pinned here, in the same spirit as invite-preview.test.ts.
 */
describe('public demo routes', () => {
  it('exempts exactly two paths', () => {
    // Growing this set is how the super-admin side of the funnel gets exposed.
    // Any addition should be a deliberate edit to this assertion.
    expect([...PUBLIC_DEMO_ROUTES].sort()).toEqual(['/demo/activate', '/demo/signup']);
  });

  it('does not exempt the super-admin list on the neighbouring path', () => {
    // The near-miss the exact-match Set exists to prevent: `startsWith('/demo')`
    // would have made every signup's name, email and company world-readable.
    expect(PUBLIC_DEMO_ROUTES.has('/demo/signups')).toBe(false);
    expect(PUBLIC_DEMO_ROUTES.has('/demo/quota/abc')).toBe(false);
  });
});

describe('requestPath', () => {
  it('strips the query string before an exact-match guard sees it', () => {
    // `request.url` includes the query string, so before this existed a campaign
    // link appending ?utm_source= to a public POST 401'd it. Live on
    // /lead-applications; inherited by the demo routes.
    expect(requestPath('/demo/signup?utm_source=linkedin')).toBe('/demo/signup');
    expect(PUBLIC_DEMO_ROUTES.has(requestPath('/demo/signup?utm_source=x'))).toBe(true);
  });

  it('leaves a path with no query string alone', () => {
    expect(requestPath('/health')).toBe('/health');
  });
});
