import { capture } from '../../lib/analytics';

/**
 * Attribution for one visit to the demo page.
 *
 * Held in `sessionStorage`, not `localStorage`: attribution is per visit, and a
 * durable copy would let a campaign that brought someone here in March get credit
 * for a signup that came from an email in June.
 *
 * Not consent-gated. It never leaves the device except inside the signup the
 * visitor deliberately submits, which is first-party data necessary to deliver the
 * demo they asked for. The PostHog copies of the same values *are* consent-gated,
 * by PostHog itself.
 */
const STORAGE_KEY = 'nb.demo.attr';

export interface DemoAttribution {
  referrer?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmTerm?: string;
  utmContent?: string;
  landingPath?: string;
}

function readStored(): DemoAttribution | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as DemoAttribution) : null;
  } catch {
    // Private mode, disabled storage, corrupt value. Attribution is nice to have.
    return null;
  }
}

/**
 * Reads the attribution for this visit, capturing it from the URL on first call
 * and reusing the stored copy afterwards.
 *
 * The first call wins deliberately: the OTP step can be reached after a refresh,
 * by which point the query string may be gone, and the *registration* is the row
 * whose source actually matters.
 */
export function resolveAttribution(): DemoAttribution {
  if (typeof window === 'undefined') return {};

  const stored = readStored();
  if (stored) return stored;

  const params = new URLSearchParams(window.location.search);
  const pick = (key: string) => params.get(key) ?? undefined;

  const attribution: DemoAttribution = {
    referrer: document.referrer || undefined,
    utmSource: pick('utm_source'),
    utmMedium: pick('utm_medium'),
    utmCampaign: pick('utm_campaign'),
    utmTerm: pick('utm_term'),
    utmContent: pick('utm_content'),
    landingPath: window.location.pathname,
  };

  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(attribution));
  } catch {
    // Not storable is not fatal — this visit simply re-derives it.
  }

  return attribution;
}

/**
 * The host of the referring page, never the full URL.
 *
 * A referrer can carry a search query or a path that identifies the person who
 * shared the link; the host answers "which channel" without any of that.
 */
function referrerHost(referrer: string | undefined): string | null {
  if (!referrer) return null;
  try {
    return new URL(referrer).host;
  } catch {
    return null;
  }
}

/** Attribution as analytics properties. Closed-vocabulary values only — no PII. */
export function attributionProps(attribution: DemoAttribution) {
  return {
    referrer_host: referrerHost(attribution.referrer),
    utm_source: attribution.utmSource ?? null,
    utm_medium: attribution.utmMedium ?? null,
    utm_campaign: attribution.utmCampaign ?? null,
  };
}

export { capture };
