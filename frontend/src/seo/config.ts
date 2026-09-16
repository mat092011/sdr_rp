import { BRAND } from '../i18n';
import type { MarketingRoute } from '../i18n/routing';

/** Canonical origin. Every absolute URL in the head and the JSON-LD is built from this. */
export const SITE_URL = 'https://neurobound.tech';

export const CONTACT_EMAIL = 'alex@neurobound.tech';

/** schema.org wants a raster logo — the SVG favicon does not qualify. */
export const LOGO_PATH = '/logo.png';
export const LOGO_SIZE = 512;

export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;

/** Stable @id anchors so every page's nodes point at one Organization / WebSite entity. */
export const ORGANIZATION_ID = `${SITE_URL}/#organization`;
export const WEBSITE_ID = `${SITE_URL}/#website`;
export const SOFTWARE_ID = `${SITE_URL}/#software`;
export const PRODUCT_ID = `${SITE_URL}/#pricing-product`;

export const SITE_NAME = BRAND;

/** Route → the `seo.*` key in the landing namespace and the OG image slug. */
export const ROUTE_SLUGS: Record<MarketingRoute, string> = {
  '/': 'home',
  '/platform': 'platform',
  '/pricing': 'pricing',
  '/contact': 'contact',
  '/privacy': 'privacy',
  '/cookies': 'cookies',
  '/demo': 'demo',
};

/**
 * Routes with a rendered card in `public/og/`. Cards are rasterised by hand from
 * `scripts/build-og.ts` output, outside the build, so a new route does not get one
 * automatically — and a card that does not exist is a broken social preview rather
 * than a missing one.
 */
const OG_CARD_ROUTES = new Set<MarketingRoute>(['/', '/platform', '/pricing', '/contact']);

export function absoluteUrl(path: string): string {
  return `${SITE_URL}${path === '/' ? '/' : path.replace(/\/$/, '')}`;
}

export function ogImagePath(route: MarketingRoute, locale: string): string {
  // Nobody shares a privacy policy, so it does not earn a card of its own; falling
  // back to the home card keeps the preview working instead of pointing four
  // `og:image` tags per locale at a 404.
  const slug = OG_CARD_ROUTES.has(route) ? ROUTE_SLUGS[route] : ROUTE_SLUGS['/'];
  return `/og/${slug}-${locale}.png`;
}
