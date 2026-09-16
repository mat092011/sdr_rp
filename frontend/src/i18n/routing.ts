import { SUPPORTED_LANGUAGES, isSupportedLanguage, type SupportedLanguage } from './index';

/**
 * URL contract for the public marketing pages.
 *
 * English is served unprefixed (`/pricing`) and every other language gets a path
 * prefix (`/de/pricing`). Search engines can only index a translation that has its
 * own URL, so the locale has to live in the path rather than in localStorage.
 *
 * This module is the single source of truth shared by the router, the landing
 * links, the prerender script and the sitemap generator.
 */

export const DEFAULT_LOCALE: SupportedLanguage = 'en';

export const NON_DEFAULT_LOCALES = SUPPORTED_LANGUAGES.filter(
  (l): l is Exclude<SupportedLanguage, 'en'> => l !== DEFAULT_LOCALE,
);

/** Unprefixed paths of the pages that get prerendered and indexed. */
export const MARKETING_ROUTES = [
  '/',
  '/platform',
  '/pricing',
  '/contact',
  '/privacy',
  '/cookies',
  '/demo',
] as const;

export type MarketingRoute = (typeof MARKETING_ROUTES)[number];

/**
 * Splits a pathname into its locale prefix and the remaining unprefixed route.
 * `/de/pricing` → `{ locale: 'de', route: '/pricing' }`
 * `/pricing`    → `{ locale: 'en', route: '/pricing' }`
 */
export function parseLocaleFromPath(pathname: string): {
  locale: SupportedLanguage;
  route: string;
} {
  const [, first = '', ...rest] = pathname.split('/');
  if (isSupportedLanguage(first) && first !== DEFAULT_LOCALE) {
    const route = `/${rest.join('/')}`;
    return { locale: first, route: route === '/' ? '/' : route.replace(/\/$/, '') };
  }
  return { locale: DEFAULT_LOCALE, route: pathname === '' ? '/' : pathname };
}

/**
 * Builds the pathname for an unprefixed route in a given locale.
 * `localePath('de', '/pricing')` → `/de/pricing`; `localePath('en', '/')` → `/`.
 */
export function localePath(locale: SupportedLanguage, route: string): string {
  const normalized = route.startsWith('/') ? route : `/${route}`;
  if (locale === DEFAULT_LOCALE) return normalized;
  return normalized === '/' ? `/${locale}` : `/${locale}${normalized}`;
}

/** True for the public marketing pages in any locale — these hide the app chrome. */
export function isMarketingPath(pathname: string): boolean {
  const { route } = parseLocaleFromPath(pathname);
  return (MARKETING_ROUTES as readonly string[]).includes(route) || route === '/landing';
}

/** Every prerendered page, in sitemap order. */
export function allMarketingPages(): { locale: SupportedLanguage; route: MarketingRoute; path: string }[] {
  return MARKETING_ROUTES.flatMap((route) =>
    SUPPORTED_LANGUAGES.map((locale) => ({ locale, route, path: localePath(locale, route) })),
  );
}
