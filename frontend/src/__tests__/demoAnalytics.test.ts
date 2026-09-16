import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

/**
 * The demo funnel collects a name, a work email and a company, and the brief is
 * explicit that none of them may reach the analytics provider. `DENIED_PROP_KEYS`
 * is the mechanism that enforces it — a comment would not survive someone adding a
 * field in six months — so this test is what keeps the mechanism honest.
 */

function fakePostHog() {
  return {
    init: vi.fn(),
    capture: vi.fn(),
    get_explicit_consent_status: vi.fn(),
    opt_in_capturing: vi.fn(),
    opt_out_capturing: vi.fn(),
  };
}

async function loadAnalytics() {
  vi.resetModules();
  return import('../lib/analytics');
}

describe('capture', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_POSTHOG_KEY', 'phc_test_key');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('sends an event with its properties', async () => {
    const { registerAnalytics, capture } = await loadAnalytics();
    const posthog = fakePostHog();
    registerAnalytics(posthog as never);

    capture('demo_registered', { locale: 'de', job_role: 'sdr', country: 'DE' });

    expect(posthog.capture).toHaveBeenCalledWith('demo_registered', {
      locale: 'de',
      job_role: 'sdr',
      country: 'DE',
    });
  });

  it('refuses personal properties outright', async () => {
    const { registerAnalytics, capture } = await loadAnalytics();
    registerAnalytics(fakePostHog() as never);

    // Loud in development, so it is caught in review rather than in a DPA audit.
    expect(() => capture('demo_registered', { email: 'a@b.com' } as never)).toThrow(/email/);
    expect(() => capture('demo_registered', { fullName: 'Ada' } as never)).toThrow(/fullName/);
    // Company is denied too: at demo volumes it identifies a person on its own.
    expect(() => capture('demo_registered', { company: 'Acme' } as never)).toThrow(/company/);
  });

  it('denies the fields the demo funnel actually holds', async () => {
    const { DENIED_PROP_KEYS } = await loadAnalytics();
    for (const key of ['email', 'fullName', 'name', 'company', 'phone', 'transcript', 'otp']) {
      expect(DENIED_PROP_KEYS.has(key)).toBe(true);
    }
  });

  it('does nothing when analytics is not configured', async () => {
    vi.stubEnv('VITE_POSTHOG_KEY', '');
    const { registerAnalytics, capture } = await loadAnalytics();
    const posthog = fakePostHog();
    registerAnalytics(posthog as never);

    // Local dev, CI and the build-time prerender all land here. It must be a
    // no-op rather than a crash — a tracking call must never break a page.
    expect(() => capture('demo_page_viewed', { locale: 'en' })).not.toThrow();
    expect(posthog.capture).not.toHaveBeenCalled();
  });
});
