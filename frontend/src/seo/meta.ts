import type { TFunction } from 'i18next';
import { BRAND, type SupportedLanguage } from '../i18n';
import {
  DEFAULT_LOCALE,
  MARKETING_ROUTES,
  localePath,
  type MarketingRoute,
} from '../i18n/routing';
import { SUPPORTED_LANGUAGES } from '../i18n';
import {
  CONTACT_EMAIL,
  LOGO_PATH,
  LOGO_SIZE,
  OG_HEIGHT,
  OG_WIDTH,
  ORGANIZATION_ID,
  PRODUCT_ID,
  ROUTE_SLUGS,
  SITE_NAME,
  SITE_URL,
  SOFTWARE_ID,
  WEBSITE_ID,
  absoluteUrl,
  ogImagePath,
} from './config';

/**
 * Everything that goes into the <head> of a marketing page, derived from the
 * landing translations so the markup can never drift from the visible copy.
 *
 * The same builder feeds both sides: `scripts/prerender.ts` serialises it into the
 * static HTML, and `<Seo>` reapplies it after a client-side route change.
 */
export interface HeadData {
  locale: SupportedLanguage;
  title: string;
  description: string;
  canonical: string;
  ogImage: string;
  alternates: { hreflang: string; href: string }[];
  /** A single schema.org @graph — emitted as one application/ld+json script. */
  jsonLd: Record<string, unknown>;
}

/** i18next locale → the `og:locale` / `inLanguage` form crawlers expect. */
const OG_LOCALES: Record<SupportedLanguage, string> = {
  en: 'en_US',
  de: 'de_DE',
  ru: 'ru_RU',
  uk: 'uk_UA',
};

type Tool = 'generate' | 'research' | 'train';
const TOOLS: Tool[] = ['generate', 'research', 'train'];

type Plan = 'enterprise';
const PLANS: Plan[] = ['enterprise'];

function hreflangFor(locale: SupportedLanguage): string {
  return locale === 'uk' ? 'uk-UA' : locale;
}

function buildAlternates(route: MarketingRoute): HeadData['alternates'] {
  const alternates = SUPPORTED_LANGUAGES.map((locale) => ({
    hreflang: hreflangFor(locale),
    href: absoluteUrl(localePath(locale, route)),
  }));
  // x-default points at the unprefixed English page — the fallback for any locale
  // that does not match one of the above.
  return [...alternates, { hreflang: 'x-default', href: absoluteUrl(localePath(DEFAULT_LOCALE, route)) }];
}

function organizationNode(t: TFunction): Record<string, unknown> {
  return {
    '@type': 'Organization',
    '@id': ORGANIZATION_ID,
    name: SITE_NAME,
    url: `${SITE_URL}/`,
    description: t('footer.tagline', { brand: BRAND }),
    email: CONTACT_EMAIL,
    logo: {
      '@type': 'ImageObject',
      url: absoluteUrl(LOGO_PATH),
      width: LOGO_SIZE,
      height: LOGO_SIZE,
    },
    contactPoint: {
      '@type': 'ContactPoint',
      contactType: 'sales',
      email: CONTACT_EMAIL,
      availableLanguage: SUPPORTED_LANGUAGES as unknown as string[],
    },
  };
}

function websiteNode(locale: SupportedLanguage): Record<string, unknown> {
  return {
    '@type': 'WebSite',
    '@id': WEBSITE_ID,
    url: `${SITE_URL}/`,
    name: SITE_NAME,
    inLanguage: locale,
    publisher: { '@id': ORGANIZATION_ID },
  };
}

function softwareNode(t: TFunction, locale: SupportedLanguage): Record<string, unknown> {
  const featureList = TOOLS.flatMap((tool) => {
    const capabilities = t(`features.${tool}.capabilities`, { returnObjects: true }) as string[];
    return Array.isArray(capabilities) ? capabilities : [];
  });
  return {
    '@type': 'SoftwareApplication',
    '@id': SOFTWARE_ID,
    name: SITE_NAME,
    applicationCategory: 'BusinessApplication',
    applicationSubCategory: 'Sales Enablement',
    operatingSystem: 'Web browser',
    url: `${SITE_URL}/`,
    inLanguage: locale,
    description: t('hero.subtitle', { brand: BRAND }),
    featureList,
    publisher: { '@id': ORGANIZATION_ID },
    // No `offers`: there is no published price to aggregate, and an AggregateOffer
    // over an empty price list serialises `Infinity` as `null` — worse than silence.
  };
}

function toolListNode(t: TFunction): Record<string, unknown> {
  return {
    '@type': 'ItemList',
    name: t('features.label'),
    itemListElement: TOOLS.map((tool, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      item: {
        '@type': 'SoftwareApplication',
        name: t(`features.${tool}.title`),
        applicationCategory: 'BusinessApplication',
        operatingSystem: 'Web browser',
        description: t(`features.${tool}.description`),
        isPartOf: { '@id': SOFTWARE_ID },
      },
    })),
  };
}

function pricingProductNode(t: TFunction, locale: SupportedLanguage): Record<string, unknown> {
  // Every plan is quote-only now, so no offer carries a price: emitting a made-up
  // figure would be worse than omitting it, and a stale one worse still.
  const offers = PLANS.map((plan) => ({
    '@type': 'Offer',
    name: t(`pricing.plans.${plan}.name`),
    description: t(`pricing.plans.${plan}.description`),
    url: absoluteUrl(localePath(locale, '/contact')),
    availability: 'https://schema.org/InStock',
    category: 'subscription',
  }));

  return {
    '@type': 'Product',
    '@id': PRODUCT_ID,
    name: SITE_NAME,
    description: t('pricing.subtitle'),
    brand: { '@id': ORGANIZATION_ID },
    url: absoluteUrl(localePath(locale, '/pricing')),
    offers,
  };
}

function contactPageNode(t: TFunction, locale: SupportedLanguage): Record<string, unknown> {
  return {
    '@type': 'ContactPage',
    url: absoluteUrl(localePath(locale, '/contact')),
    name: t('contact.label'),
    description: t('contact.subtitle', { brand: SITE_NAME }),
    inLanguage: locale,
    mainEntity: { '@id': ORGANIZATION_ID },
  };
}

function faqNode(t: TFunction): Record<string, unknown> | null {
  const faqs = t('pricing.faqs', { returnObjects: true }) as { q: string; a: string }[];
  if (!Array.isArray(faqs) || faqs.length === 0) return null;
  return {
    '@type': 'FAQPage',
    mainEntity: faqs.map((faq) => ({
      '@type': 'Question',
      name: faq.q,
      acceptedAnswer: { '@type': 'Answer', text: faq.a },
    })),
  };
}

function breadcrumbNode(
  t: TFunction,
  locale: SupportedLanguage,
  route: MarketingRoute,
): Record<string, unknown> | null {
  if (route === '/') return null;
  return {
    '@type': 'BreadcrumbList',
    itemListElement: [
      {
        '@type': 'ListItem',
        position: 1,
        name: SITE_NAME,
        item: absoluteUrl(localePath(locale, '/')),
      },
      {
        '@type': 'ListItem',
        position: 2,
        name: t(`${ROUTE_SLUGS[route]}.label`),
        item: absoluteUrl(localePath(locale, route)),
      },
    ],
  };
}

/**
 * Builds the head data for one marketing page.
 * `t` must be bound to the `landing` namespace and the target locale.
 */
export function buildHead(
  route: MarketingRoute,
  locale: SupportedLanguage,
  t: TFunction,
): HeadData {
  const slug = ROUTE_SLUGS[route];
  const canonical = absoluteUrl(localePath(locale, route));
  const title = t(`seo.${slug}.title`, { brand: BRAND });
  const description = t(`seo.${slug}.description`, { brand: BRAND });

  const webPage = {
    '@type': 'WebPage',
    '@id': `${canonical}#webpage`,
    url: canonical,
    name: title,
    description,
    inLanguage: locale,
    isPartOf: { '@id': WEBSITE_ID },
    about: { '@id': ORGANIZATION_ID },
    primaryImageOfPage: { '@type': 'ImageObject', url: absoluteUrl(ogImagePath(route, locale)) },
  };

  const nodes: (Record<string, unknown> | null)[] = [
    organizationNode(t),
    websiteNode(locale),
    webPage,
    breadcrumbNode(t, locale, route),
  ];

  if (route === '/') nodes.push(softwareNode(t, locale));
  if (route === '/platform') nodes.push(softwareNode(t, locale), toolListNode(t));
  if (route === '/pricing') nodes.push(pricingProductNode(t, locale), faqNode(t));
  if (route === '/contact') nodes.push(contactPageNode(t, locale));

  return {
    locale,
    title,
    description,
    canonical,
    ogImage: absoluteUrl(ogImagePath(route, locale)),
    alternates: buildAlternates(route),
    jsonLd: {
      '@context': 'https://schema.org',
      '@graph': nodes.filter((n): n is Record<string, unknown> => n !== null),
    },
  };
}

/**
 * Marks every tag this module owns, so `<Seo>` can replace exactly the ones the
 * prerender wrote when the user navigates client-side.
 */
export const SEO_TAG_ATTR = 'data-seo';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Serialises `HeadData` into head tags. `<title>` is returned separately because
 * the prerender replaces the template's existing one and the client sets
 * `document.title` instead of swapping the element.
 */
export function renderHeadTags(head: HeadData): { title: string; tags: string } {
  const meta = (attrs: string) => `<meta ${SEO_TAG_ATTR} ${attrs} />`;
  const link = (attrs: string) => `<link ${SEO_TAG_ATTR} ${attrs} />`;

  const tags = [
    meta(`name="description" content="${escapeHtml(head.description)}"`),
    link(`rel="canonical" href="${head.canonical}"`),
    ...head.alternates.map((a) => link(`rel="alternate" hreflang="${a.hreflang}" href="${a.href}"`)),
    meta('property="og:type" content="website"'),
    meta(`property="og:site_name" content="${escapeHtml(SITE_NAME)}"`),
    meta(`property="og:title" content="${escapeHtml(head.title)}"`),
    meta(`property="og:description" content="${escapeHtml(head.description)}"`),
    meta(`property="og:url" content="${head.canonical}"`),
    meta(`property="og:image" content="${head.ogImage}"`),
    meta(`property="og:image:width" content="${OG_WIDTH}"`),
    meta(`property="og:image:height" content="${OG_HEIGHT}"`),
    meta(`property="og:locale" content="${OG_LOCALES[head.locale]}"`),
    ...SUPPORTED_LANGUAGES.filter((l) => l !== head.locale).map((l) =>
      meta(`property="og:locale:alternate" content="${OG_LOCALES[l]}"`),
    ),
    meta('name="twitter:card" content="summary_large_image"'),
    meta(`name="twitter:title" content="${escapeHtml(head.title)}"`),
    meta(`name="twitter:description" content="${escapeHtml(head.description)}"`),
    meta(`name="twitter:image" content="${head.ogImage}"`),
    meta('name="robots" content="index, follow, max-image-preview:large, max-snippet:-1"'),
    // An unescaped `</` inside the script body would close the tag early.
    `<script ${SEO_TAG_ATTR} type="application/ld+json">${JSON.stringify(head.jsonLd).replace(
      /</g,
      '\\u003c',
    )}</script>`,
  ];

  return { title: `<title>${escapeHtml(head.title)}</title>`, tags: tags.join('\n    ') };
}

export { MARKETING_ROUTES };
