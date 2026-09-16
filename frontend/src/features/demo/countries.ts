/**
 * The country field's options.
 *
 * A closed list rather than free text for two reasons: the gateway stores an
 * ISO-3166-1 alpha-2 code (the CHECK in migration 0024 enforces the length), and a
 * closed vocabulary is safe to send to analytics as a cohort dimension, where a
 * typed-in value would not be.
 *
 * Labels come from `Intl.DisplayNames` in the page's own language, so this file
 * holds no translated strings and cannot drift from the locale files.
 */
export const COUNTRY_CODES = [
  'DE', 'AT', 'CH', 'GB', 'IE', 'US', 'CA', 'NL', 'BE', 'LU', 'FR', 'ES', 'PT', 'IT',
  'DK', 'SE', 'NO', 'FI', 'IS', 'EE', 'LV', 'LT', 'PL', 'CZ', 'SK', 'HU', 'SI', 'HR',
  'RO', 'BG', 'GR', 'CY', 'MT', 'UA', 'MD', 'RS', 'BA', 'ME', 'MK', 'AL', 'TR', 'IL',
  'AE', 'SA', 'ZA', 'IN', 'SG', 'AU', 'NZ', 'JP', 'KR', 'BR', 'MX', 'AR', 'CL',
] as const;

export type CountryCode = (typeof COUNTRY_CODES)[number];

/**
 * Sorted by the visitor's own language, so a German speaker gets Ö where they
 * expect it. Falls back to the raw code where `Intl.DisplayNames` is unavailable.
 */
export function countryOptions(locale: string): { code: string; label: string }[] {
  let display: Intl.DisplayNames | null = null;
  try {
    display = new Intl.DisplayNames([locale], { type: 'region' });
  } catch {
    display = null;
  }

  return COUNTRY_CODES.map((code) => ({ code, label: display?.of(code) ?? code })).sort((a, b) =>
    a.label.localeCompare(b.label, locale),
  );
}

/**
 * A sensible default from the browser's locale — `de-AT` means Austria, not
 * Germany. Returns null rather than guessing when the locale carries no region,
 * so the field stays unset and the visitor has to choose.
 *
 * The type check is on `navigator.language`, not on `navigator`: the build-time
 * prerender runs in Bun, where `navigator` exists but carries no `language`, and
 * `new Intl.Locale(undefined)` throws — which took the whole page's SSR render
 * down until it was caught here.
 */
export function guessCountry(): string | null {
  if (typeof navigator === 'undefined' || typeof navigator.language !== 'string') return null;
  try {
    const region = new Intl.Locale(navigator.language).region;
    if (!region) return null;
    return (COUNTRY_CODES as readonly string[]).includes(region) ? region : null;
  } catch {
    // A malformed navigator.language must cost a default, not the form.
    return null;
  }
}
