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

import {
  MARKETING_ROUTES,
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

/** Vite manifest key for the lazy chunk that owns each route. */
const ROUTE_MODULES: Record<string, string> = {
  '/': 'src/features/landing/LandingPage.tsx',
  '/platform': 'src/features/landing/PlatformPage.tsx',
  '/pricing': 'src/features/landing/PricingPage.tsx',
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
  route: string,
  locale: string,
  markup: string,
): string {
  const headData = head(route as never, locale as never);
  const { title, tags } = renderHeadTags(headData);
  const { css, js } = collectAssets(manifest, ROUTE_MODULES[route]);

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
 * A plain-text brief for generative engines, built from the same translations as the
 * pages so it cannot go stale. Answers the questions an LLM is actually asked:
 * what is it, what does it do, what does it cost.
 */
function buildLlmsTxt(): string {
  const t = landingT('en');
  const brand = 'Neurobound';
  const tools = ['generate', 'research', 'train'] as const;
  const plans = ['starter', 'pro', 'enterprise'] as const;
  const faqs = t('pricing.faqs', { returnObjects: true }) as { q: string; a: string }[];

  const lines = [
    `# ${brand}`,
    '',
    `> ${t('hero.subtitle', { brand })}`,
    '',
    `${brand} is a multi-tenant AI sales enablement platform for B2B outbound teams.`,
    `Site: ${SITE_URL}`,
    `Contact: alex@neurobound.tech`,
    `Languages: ${SUPPORTED_LANGUAGES.join(', ')}`,
    '',
    '## Capabilities',
    '',
    ...tools.flatMap((tool) => [
      `### ${t(`features.${tool}.title`)} — ${t(`features.${tool}.tagline`)}`,
      t(`features.${tool}.description`),
      ...((t(`features.${tool}.capabilities`, { returnObjects: true }) as string[]) ?? []).map(
        (c) => `- ${c}`,
      ),
      '',
    ]),
    '## Pricing',
    '',
    ...plans.map((plan) => {
      const period = t(`pricing.plans.${plan}.period`) || '';
      return `- **${t(`pricing.plans.${plan}.name`)}** — ${t(`pricing.plans.${plan}.price`)}${period}: ${t(`pricing.plans.${plan}.description`)}`;
    }),
    '',
    t('pricing.subtitle'),
    '',
    '## FAQ',
    '',
    ...faqs.flatMap((faq) => [`### ${faq.q}`, faq.a, '']),
    '## Pages',
    '',
    ...MARKETING_ROUTES.map((route: string) => `- ${SITE_URL}${route}`),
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
