import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

/**
 * Pins the consent half of `posthog.init`.
 *
 * These three options are the whole argument for the design: strict opt-in that
 * still counts the traffic. Drop `cookieless_mode` and the baseline quietly loses
 * everyone who never answers the banner; drop either `opt_out_*` and the app
 * stores an identifier before anyone agreed to it. Both failures are invisible in
 * the UI, which is why they are asserted here rather than left to a manual check.
 */

function fakePostHog() {
  return {
    init: vi.fn(),
    get_explicit_consent_status: vi.fn(),
    opt_in_capturing: vi.fn(),
    opt_out_capturing: vi.fn(),
  };
}

async function loadAnalytics() {
  vi.resetModules();
  return import('../lib/analytics');
}

describe('analytics consent configuration', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_POSTHOG_KEY', 'phc_test_key');
    vi.stubEnv('VITE_POSTHOG_HOST', 'https://eu.i.posthog.com');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('starts opted out, without persistence, but still capturing cookieless', async () => {
    const { registerAnalytics } = await loadAnalytics();
    const posthog = fakePostHog();

    registerAnalytics(posthog as never);

    const [key, options] = posthog.init.mock.calls[0];
    expect(key).toBe('phc_test_key');
    expect(options).toMatchObject({
      opt_out_capturing_by_default: true,
      opt_out_persistence_by_default: true,
      cookieless_mode: 'on_reject',
    });
  });

  it('ingests to the EU host', async () => {
    const { registerAnalytics } = await loadAnalytics();
    const posthog = fakePostHog();

    registerAnalytics(posthog as never);

    expect(posthog.init.mock.calls[0][1]).toMatchObject({
      api_host: 'https://eu.i.posthog.com',
      person_profiles: 'identified_only',
    });
  });

  it('does not initialise at all without a key', async () => {
    vi.stubEnv('VITE_POSTHOG_KEY', '');
    const { registerAnalytics, analyticsEnabled, consentStatus } = await loadAnalytics();
    const posthog = fakePostHog();

    registerAnalytics(posthog as never);

    expect(analyticsEnabled).toBe(false);
    expect(posthog.init).not.toHaveBeenCalled();
    // No client means the banner has nothing to ask about.
    expect(consentStatus()).toBeNull();
  });

  it('routes the choice to PostHog rather than storing it separately', async () => {
    const { registerAnalytics, setConsent, consentStatus } = await loadAnalytics();
    const posthog = fakePostHog();
    posthog.get_explicit_consent_status.mockReturnValue('pending');

    registerAnalytics(posthog as never);

    expect(consentStatus()).toBe('pending');

    setConsent(true);
    expect(posthog.opt_in_capturing).toHaveBeenCalledOnce();

    setConsent(false);
    expect(posthog.opt_out_capturing).toHaveBeenCalledOnce();
  });
});
