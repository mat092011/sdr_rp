import type { PostHog } from 'posthog-js';

// PostHog is opt-in per environment: without a key nothing initialises, so local
// development, CI and forks stay silent instead of polluting the project with
// events that did not come from a real user.
const KEY = import.meta.env.VITE_POSTHOG_KEY as string | undefined;

// EU cloud. Ingestion and the UI are different hosts, and getting `api_host`
// wrong is the one mistake that silently ships EU customer data to the US — the
// exact thing choosing EU cloud was meant to prevent.
const HOST = (import.meta.env.VITE_POSTHOG_HOST as string | undefined) ?? 'https://eu.i.posthog.com';
const UI_HOST = 'https://eu.posthog.com';

export const analyticsEnabled = Boolean(KEY);

let client: PostHog | null = null;
let readyListeners: Array<() => void> = [];

/**
 * Takes the SDK rather than importing it, so that `posthog-js` is reachable only
 * from main.tsx — the browser-only entry. App.tsx is also pulled in by
 * entry-server.tsx for the build-time prerender of the marketing pages, and
 * anything it can reach ends up in the server graph. Keeping the SDK out of that
 * graph means a future version of it touching `window` at module scope cannot
 * break the prerender in CI. The `import type` above is erased at build.
 */
export function registerAnalytics(posthog: PostHog): void {
  if (!analyticsEnabled) return;

  posthog.init(KEY as string, {
    api_host: HOST,
    ui_host: UI_HOST,

    // The app is a single-page app: the default fires one pageview when the SDK
    // boots and then goes quiet, which would make every route change after the
    // first one invisible. 'history_change' hooks the History API instead.
    capture_pageview: 'history_change',

    // Anonymous visitors on the prerendered marketing pages do not get a person
    // profile; only signed-in users do. Keeps the person table meaningful and
    // narrows how much is held about people who only ever read the landing page.
    person_profiles: 'identified_only',

    // ── Consent ──
    // Nothing is written to the device until someone says yes: no choice yet
    // counts as opted out, and opted out disables SDK persistence rather than
    // merely suppressing sends.
    opt_out_capturing_by_default: true,
    opt_out_persistence_by_default: true,

    // …but "no cookie" does not have to mean "no data". In cookieless mode
    // PostHog still records the visit, with no cookie, no localStorage and no
    // durable identifier. That is what makes strict opt-in affordable here:
    // the usual price is losing most of the traffic baseline, and the baseline
    // is the entire reason analytics went in before the redesign.
    cookieless_mode: 'on_reject',
  });

  client = posthog;
  const waiting = readyListeners;
  readyListeners = [];
  for (const listener of waiting) listener();
}

/**
 * The SDK is fetched in its own chunk, so `getAnalytics()` returns null for the
 * first moments of a visit. Anything that reads the client on mount — the consent
 * banner asking whether to appear, the identity bridge — would silently do nothing
 * if it only looked once, so it subscribes here instead and is called again when
 * the SDK lands.
 *
 * Fires immediately when the client is already there, so a caller never has to
 * branch on which of the two happened. Returns an unsubscribe for effect cleanup.
 */
export function onAnalyticsReady(listener: () => void): () => void {
  if (client) {
    listener();
    return () => {};
  }
  readyListeners.push(listener);
  return () => {
    readyListeners = readyListeners.filter((l) => l !== listener);
  };
}

/** Null until registered — and always null during the prerender. */
export function getAnalytics(): PostHog | null {
  return client;
}

export type ConsentStatus = 'granted' | 'denied' | 'pending';

/**
 * The visitor's explicit choice, or `null` when there is no analytics at all
 * (no key — local dev, CI, a fork). `null` is what keeps the banner from asking
 * for consent to something that is not running.
 *
 * Note this reports only what was explicitly chosen: with
 * `opt_out_capturing_by_default` the effective state before any choice is
 * "opted out", yet this still says `'pending'` — which is exactly the question
 * the banner needs answered.
 */
export function consentStatus(): ConsentStatus | null {
  return client ? client.get_explicit_consent_status() : null;
}

/** Records the choice. PostHog owns the storage, so there is no second source of truth. */
export function setConsent(granted: boolean): void {
  if (!client) return;
  if (granted) client.opt_in_capturing();
  else client.opt_out_capturing();
}

/**
 * Every custom event this app sends, as a closed set.
 *
 * A union rather than a string, so the vocabulary is reviewable in one place and
 * renaming an event is a compile error rather than a silently orphaned funnel.
 */
export type AnalyticsEvent =
  // Somebody left a marketing page *for* /demo. Deliberately not the same event
  // as `demo_cta_clicked`, which fires on /demo itself and does not navigate: one
  // measures which page sends traffic to the funnel, the other measures whether
  // the funnel's own button gets pressed, and folding them together would make
  // the demo page's conversion rate exceed one.
  | 'demo_referral_clicked'
  | 'demo_page_viewed'
  | 'demo_cta_clicked'
  | 'demo_form_started'
  | 'demo_registered'
  | 'demo_verified'
  | 'demo_scenario_opened'
  | 'demo_test_started';

export type AnalyticsProps = Record<string, string | number | boolean | null | undefined>;

/**
 * Property names that must never reach the analytics provider.
 *
 * This is the mechanism, not a convention. A comment saying "don't send PII" does
 * not survive someone adding a field in six months; a throw in development does.
 * `company` is on the list despite being firmographic rather than personal: at the
 * volumes a demo funnel produces, one company name plus a timestamp identifies a
 * person.
 */
export const DENIED_PROP_KEYS = new Set([
  'email',
  'name',
  'full_name',
  'fullName',
  'first_name',
  'last_name',
  'phone',
  'company',
  'transcript',
  'message',
  'code',
  'otp',
  'password',
]);

/**
 * Send one product event.
 *
 * No-ops when analytics is not configured, when the visitor has not consented
 * (PostHog enforces that itself), and during the build-time prerender, where
 * `client` is null because `registerAnalytics` is only ever called from main.tsx.
 */
export function capture(event: AnalyticsEvent, props?: AnalyticsProps): void {
  if (!client) return;

  if (props) {
    const denied = Object.keys(props).filter((key) => DENIED_PROP_KEYS.has(key));
    if (denied.length > 0) {
      const message = `analytics: refusing to send personal properties (${denied.join(', ')}) on "${event}"`;
      // Loud in development so it is caught in review; in production the event is
      // still worth having without the offending keys, and a thrown error inside a
      // tracking call must never break the page.
      if (import.meta.env.DEV) throw new Error(message);
      console.error(message);
      const safe: AnalyticsProps = {};
      for (const [key, value] of Object.entries(props)) {
        if (!DENIED_PROP_KEYS.has(key)) safe[key] = value;
      }
      client.capture(event, safe);
      return;
    }
  }

  client.capture(event, props);
}
