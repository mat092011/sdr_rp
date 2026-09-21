/**
 * Turns the client SPA build into static HTML for the marketing pages.
 *
 * Run after both Vite builds:
 *   vite build && vite build --ssr src/entry-server.tsx --outDir dist-ssr && bun scripts/prerender.ts
 *
 * Emits, into `dist/`:
 *   index.html, platform/, pricing/ and the same three under /de, /ru, /uk
 *   app.html    — the untouched SPA shell, noindex; Caddy's fallback for app routes
 *   sitemap.xml — every page with its hreflang alternates
 *   llms.txt    — a plain-text product summary for generative engines
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { MarketingRoute } from '../src/i18n/routing';
import {
  SITE_URL,
  SUPPORTED_LANGUAGES,
  allMarketingPages,
  head,
  landingT,
  localePath,
  render,
  renderHeadTags,
} from '../dist-ssr/entry-server.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');

/**
 * Vite manifest key for the lazy chunk that owns each route.
 *
 * Typed against `MarketingRoute` rather than `string`: a route added to
 * MARKETING_ROUTES without an entry here used to typecheck and then crash
 * `collectAssets` at build time with no clue which route was missing.
 */
const ROUTE_MODULES: Record<MarketingRoute, string> = {
  '/': 'src/features/landing/LandingPage.tsx',
  '/platform': 'src/features/landing/PlatformPage.tsx',
  '/pricing': 'src/features/landing/PricingPage.tsx',
  '/contact': 'src/features/landing/ContactPage.tsx',
  '/privacy': 'src/features/landing/PrivacyPage.tsx',
  '/cookies': 'src/features/landing/CookiesPage.tsx',
  '/demo': 'src/features/demo/DemoPage.tsx',
};

type ManifestEntry = { file: string; css?: string[]; imports?: string[] };
type Manifest = Record<string, ManifestEntry>;

/**
 * Walks a module and its static imports, collecting the stylesheets and chunks the
 * route needs. The landing pages are code-split, so none of this is in the template.
 */
function collectAssets(manifest: Manifest, key: string, seen = new Set<string>()) {
  const css = new Set<string>();
  const js = new Set<string>();
  const walk = (k: string) => {
    if (seen.has(k)) return;
    seen.add(k);
    const entry = manifest[k];
    if (!entry) return;
    js.add(entry.file);
    entry.css?.forEach((f) => css.add(f));
    entry.imports?.forEach(walk);
  };
  walk(key);
  return { css: [...css], js: [...js] };
}

/** Without JS the IntersectionObserver never fires and `Reveal` stays invisible. */
const NOSCRIPT_STYLE =
  '<noscript><style>[data-reveal]{opacity:1 !important;transform:none !important}</style></noscript>';

function injectIntoHead(html: string, snippet: string): string {
  return html.replace('</head>', `    ${snippet}\n  </head>`);
}

function buildPage(
  template: string,
  manifest: Manifest,
  route: MarketingRoute,
  locale: string,
  markup: string,
): string {
  const headData = head(route, locale as never);
  const { title, tags } = renderHeadTags(headData);
  const { css, js } = collectAssets(manifest, ROUTE_MODULES[route]);

  // English is in the bundle; the other three dictionaries are fetched. Without a
  // preload here the browser cannot even discover that chunk until it has parsed
  // and run the entry — and the client render waits on it, because it replaces
  // this page's German markup wholesale. Preloading puts that fetch alongside the
  // entry's instead of after it.
  if (locale !== 'en') {
    const locale_ = collectAssets(manifest, `src/i18n/locales/${locale}/index.ts`);
    locale_.js.forEach((f) => js.push(f));
    locale_.css.forEach((f) => css.push(f));
  }

  const assetTags = [
    ...css.filter((f) => !template.includes(f)).map((f) => `<link rel="stylesheet" href="/${f}" />`),
    ...js.filter((f) => !template.includes(f)).map((f) => `<link rel="modulepreload" href="/${f}" />`),
  ].join('\n    ');

  let html = template
    .replace('<html lang="en">', `<html lang="${locale}">`)
    .replace(/<title>[\s\S]*?<\/title>/, title)
    .replace('<div id="root"></div>', `<div id="root">${markup}</div>`);

  return injectIntoHead(html, [tags, assetTags, NOSCRIPT_STYLE].filter(Boolean).join('\n    '));
}

function buildSitemap(): string {
  const pages = allMarketingPages();
  const urls = pages
    .map(({ locale, route, path }) => {
      const alternates = SUPPORTED_LANGUAGES.map(
        (alt: string) =>
          `    <xhtml:link rel="alternate" hreflang="${alt === 'uk' ? 'uk-UA' : alt}" href="${SITE_URL}${localePath(alt as never, route)}" />`,
      ).join('\n');
      return [
        '  <url>',
        `    <loc>${SITE_URL}${path}</loc>`,
        alternates,
        `    <xhtml:link rel="alternate" hreflang="x-default" href="${SITE_URL}${route}" />`,
        `    <changefreq>weekly</changefreq>`,
        `    <priority>${route === '/' ? '1.0' : '0.8'}</priority>`,
        '  </url>',
      ].join('\n');
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls}
</urlset>
`;
}

/**
 * A brief for generative engines, built from the same translations as the pages so
 * it cannot go stale. Answers what an LLM actually gets asked: what is it, what does
 * it do, what does it cost.
 *
 * Follows the llmstxt.org structure — an H1, a blockquote summary, then H2 sections
 * whose entries are `- [name](url): description` link lists. Validators reject a
 * file with no Markdown links, so every entry points at the page that backs it.
 */
function buildLlmsTxt(): string {
  const t = landingT('en');
  const brand = 'Neurobound';
  // The same four steps the showcase walks, in the same order. It was three
  // `features.<tool>` entries with a tagline and a capability list until
  // 2026-09-06; that shape is gone, and this file is the one consumer of those
  // keys outside the components — which is why deleting them failed the build
  // here rather than showing up as an empty section in `llms.txt`.
  const steps = ['call', 'report', 'research', 'generate'] as const;
  const faqs = t('pricing.faqs', { returnObjects: true }) as { q: string; a: string }[];

  /** Collapses a multi-line value: one link entry must stay on one line. */
  const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();
  const link = (name: string, path: string, description: string) =>
    `- [${oneLine(name)}](${SITE_URL}${path}): ${oneLine(description)}`;

  const lines = [
    `# ${brand}`,
    '',
    `> ${oneLine(t('hero.subtitle', { brand }))}`,
    '',
    `${brand} is a multi-tenant AI sales enablement platform for B2B outbound teams.`,
    `There is one Enterprise plan and no published price: it is agreed on a call, and`,
    `access starts with an application at ${SITE_URL}/contact. Contact: alex@neurobound.tech.`,
    `Available in ${SUPPORTED_LANGUAGES.join(', ')}; non-English pages live under a path`,
    `prefix, for example ${SITE_URL}/de/pricing.`,
    '',
    '## Pages',
    '',
    link(brand, '/', t('footer.tagline', { brand })),
    link(t('platform.label'), '/platform', t('platform.subtitle', { brand })),
    link(t('pricing.label'), '/pricing', t('pricing.subtitle')),
    link(t('contact.label'), '/contact', t('contact.subtitle', { brand })),
    '',
    '## Capabilities',
    '',
    // Problem then answer, the way the page states it. A crawler summarising this
    // gets what each capability is *for*, which the old capability lists never said.
    ...steps.map((step) =>
      link(
        t(`features.steps.${step}.title`),
        '/platform',
        `${t(`features.steps.${step}.problem`)} ${t(`features.steps.${step}.solution`)}`,
      ),
    ),
    '',
    '## Pricing',
    '',
    // One plan and no figure to quote, so the entry states the plan and how a price
    // is reached. A crawler that sees a number here will repeat it for months.
    link(
      t('pricing.plans.enterprise.name'),
      '/pricing',
      `${t('pricing.plans.enterprise.description')} ${t('pricing.subtitle')}`,
    ),
    link(t('apply.headline'), '/contact', t('apply.subtitle')),
    '',
    '## FAQ',
    '',
    ...faqs.map((faq) => link(faq.q, '/pricing', faq.a)),
    '',
    '## Optional',
    '',
    link('Sitemap', '/sitemap.xml', 'Every page in every language, with hreflang alternates'),
    link('Robots', '/robots.txt', 'Crawl rules; AI crawlers are allowed on the marketing pages'),
    '',
  ];

  return lines.join('\n');
}

async function main() {
  const template = await readFile(join(DIST, 'index.html'), 'utf8');
  const manifest: Manifest = JSON.parse(
    await readFile(join(DIST, '.vite', 'manifest.json'), 'utf8'),
  );

  // The SPA shell for every non-marketing route: Caddy falls back to this instead of
  // index.html, so /dashboard is never served the landing page's markup.
  await writeFile(
    join(DIST, 'app.html'),
    injectIntoHead(template, '<meta name="robots" content="noindex, nofollow" />'),
    'utf8',
  );

  for (const { locale, route, path } of allMarketingPages()) {
    const markup = await render(path, locale);
    const html = buildPage(template, manifest, route, locale, markup);
    const outDir = join(DIST, path === '/' ? '' : path.slice(1));
    await mkdir(outDir, { recursive: true });
    await writeFile(join(outDir, 'index.html'), html, 'utf8');
    console.log(`prerendered ${path} (${(html.length / 1024).toFixed(1)} kB)`);
  }

  await writeFile(join(DIST, 'sitemap.xml'), buildSitemap(), 'utf8');
  await writeFile(join(DIST, 'llms.txt'), buildLlmsTxt(), 'utf8');
  console.log('wrote app.html, sitemap.xml, llms.txt');
}

await main();

// The client modules pulled in by the SSR bundle (auth client, query client) leave
// handles open, and a build step that never exits would hang the deploy.
process.exit(0);
