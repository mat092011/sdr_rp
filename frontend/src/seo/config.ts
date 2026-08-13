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
};

export function absoluteUrl(path: string): string {
  return `${SITE_URL}${path === '/' ? '/' : path.replace(/\/$/, '')}`;
}

export function ogImagePath(route: MarketingRoute, locale: string): string {
  return `/og/${ROUTE_SLUGS[route]}-${locale}.png`;
}
