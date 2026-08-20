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
  });

  client = posthog;
}

/** Null until registered — and always null during the prerender. */
export function getAnalytics(): PostHog | null {
  return client;
}
