import { DEFAULT_LOCALE, isMarketingPath, parseLocaleFromPath } from './routing';
import { LOCAL_STORAGE_KEY, isSupportedLanguage, type SupportedLanguage } from './index';

/** The visitor's own preference, independent of whatever URL they arrived on. */
export function readStoredPreference(): SupportedLanguage | null {
  if (typeof window === 'undefined') return null;
  const stored = window.localStorage.getItem(LOCAL_STORAGE_KEY);
  if (isSupportedLanguage(stored)) return stored;
  const nav = window.navigator?.language?.slice(0, 2).toLowerCase();
  if (isSupportedLanguage(nav)) return nav;
  return null;
}

/**
 * The language the very first render must be in.
 *
 * It lives here rather than inside LocaleProvider because main.tsx has to answer
 * the same question earlier still: with the dictionaries loaded per language, the
 * right one must be in memory before React renders, or the client's first paint
 * replaces a prerendered /de page with English.
 */
export function readInitialLanguage(pathname: string): SupportedLanguage {
  const { locale } = parseLocaleFromPath(pathname);
  // A locale-prefixed marketing URL is an explicit request for that language.
  if (locale !== DEFAULT_LOCALE) return locale;
  // An unprefixed marketing URL is served as prerendered English, so the first
  // render has to be English or it would not match the HTML. `useLocaleRedirect`
  // then moves a visitor with another preference to their own locale's URL.
  if (isMarketingPath(pathname)) return DEFAULT_LOCALE;
  return readStoredPreference() ?? DEFAULT_LOCALE;
}
