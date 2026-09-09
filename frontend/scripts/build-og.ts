/**
 * Writes the Open Graph card sources — one 1200x630 HTML page per marketing page
 * and locale, plus the 512x512 Organization logo — into `og-src/`.
 *
 * They are rasterised in a second, manual step (see README "Open Graph images");
 * the PNGs land in `public/og/` and are committed, so neither the dev loop nor the
 * deploy depends on a headless browser.
 *
 *   bun scripts/build-og.ts
 *   agent-browser screenshot file://…/og-src/home-en.html --out public/og/home-en.png
 *
 * The headline text comes from the same landing translations as the pages, so a
 * copy change is one regeneration away from being correct everywhere.
 *
 * The face is Geist, matching `--font-sans`. It was Outfit until 2026-09-05, which
 * made these cards the last place the old family survived: `check-tokens.ts` scans
 * `src/` only, so nothing here is reachable by the fonts ratchet, and the swap that
 * replaced Outfit everywhere else missed this file for exactly that reason. It was
 * not only a consistency problem — Outfit ships no cyrillic, so the ru and uk cards
 * were being rasterised in whatever the headless browser fell back to. That is a
 * bug you can only see by looking at the PNG, which is why the ratchet now walks
 * this directory too.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { SUPPORTED_LANGUAGES, landingT } from '../dist-ssr/entry-server.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'og-src');

const BRAND = 'Neurobound';
const PAGE_BG = '#030b1a';
const TEXT = '#f0f4ff';
const MUTED = '#85a8ff';

const LOGO_SVG = `
<svg width="100%" height="100%" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.2"
     stroke-linecap="round" stroke-linejoin="round">
  <circle cx="12" cy="12" r="2" /><circle cx="4" cy="6" r="2" /><circle cx="20" cy="6" r="2" />
  <circle cx="4" cy="18" r="2" /><circle cx="20" cy="18" r="2" />
  <line x1="6" y1="6" x2="10" y2="11" /><line x1="18" y1="6" x2="14" y2="11" />
  <line x1="6" y1="18" x2="10" y2="13" /><line x1="18" y1="18" x2="14" y2="13" />
</svg>`;

/** Page slug → the landing keys that make up the card's headline and subline. */
const CARDS = {
  home: { headline: ['hero.headlineLine1', 'hero.headlineLine2'], sub: 'footer.tagline' },
  platform: {
    headline: ['platform.headlineLine1', 'platform.headlineLine2'],
    sub: 'platform.subtitle',
  },
  pricing: { headline: ['pricing.headlineLine1', 'pricing.headlineLine2'], sub: 'pricing.subtitle' },
  contact: { headline: ['contact.headlineLine1', 'contact.headlineLine2'], sub: 'contact.subtitle' },
} as const;

function shell(width: number, height: number, body: string): string {
  return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="https://fonts.googleapis.com/css2?family=Geist:wght@400..800&display=swap" rel="stylesheet" />
    <style>
      * { box-sizing: border-box; margin: 0; }
      html, body { width: ${width}px; height: ${height}px; }
      body {
        background: ${PAGE_BG};
        font-family: Geist, system-ui, sans-serif;
        color: ${TEXT};
        overflow: hidden;
        position: relative;
      }
      /* Same brand glow the hero uses, so the card reads as part of the site. */
      body::after {
        content: '';
        position: absolute; inset: -20%;
        background: radial-gradient(circle at 78% 18%, rgba(0, 82, 255, 0.45), transparent 55%),
                    radial-gradient(circle at 8% 92%, rgba(77, 120, 255, 0.22), transparent 50%);
      }
      .content { position: relative; z-index: 1; height: 100%; }
    </style>
  </head>
  <body><div class="content">${body}</div></body>
</html>
`;
}

function card(headline: string[], sub: string): string {
  return shell(
    1200,
    630,
    `
      <div style="height:100%;display:flex;flex-direction:column;justify-content:space-between;padding:72px 80px;">
        <div style="display:flex;align-items:center;gap:16px;">
          <div style="width:56px;height:56px;border-radius:16px;padding:13px;
                      background:linear-gradient(135deg,#0033e6,#0078ff);">${LOGO_SVG}</div>
          <span style="font-size:32px;font-weight:700;letter-spacing:0.01em;">neurobound</span>
        </div>

        <h1 style="font-size:76px;font-weight:800;line-height:1.06;letter-spacing:-0.03em;max-width:960px;">
          ${headline[0]}<br />
          <span style="background:linear-gradient(135deg,#4d78ff,#00d4ff);-webkit-background-clip:text;
                       -webkit-text-fill-color:transparent;">${headline[1]}</span>
        </h1>

        <div style="display:flex;align-items:flex-end;justify-content:space-between;gap:48px;">
          <p style="font-size:26px;line-height:1.5;color:${MUTED};max-width:760px;">${sub}</p>
          <span style="font-size:24px;font-weight:600;color:${MUTED};white-space:nowrap;">neurobound.tech</span>
        </div>
      </div>`,
  );
}

function logo(): string {
  return shell(
    512,
    512,
    `<div style="height:100%;display:flex;align-items:center;justify-content:center;">
       <div style="width:352px;height:352px;border-radius:88px;padding:80px;
                   background:linear-gradient(135deg,#0033e6,#0078ff);">${LOGO_SVG}</div>
     </div>`,
  );
}

async function main() {
  await mkdir(OUT, { recursive: true });

  for (const locale of SUPPORTED_LANGUAGES) {
    const t = landingT(locale);
    for (const [slug, keys] of Object.entries(CARDS)) {
      const headline = keys.headline.map((k) => t(k, { brand: BRAND }));
      const html = card(headline, t(keys.sub, { brand: BRAND }));
      await writeFile(join(OUT, `${slug}-${locale}.html`), html, 'utf8');
    }
  }

  await writeFile(join(OUT, 'logo.html'), logo(), 'utf8');
  console.log(
    `wrote ${SUPPORTED_LANGUAGES.length * Object.keys(CARDS).length + 1} card sources to og-src/`,
  );
}

await main();
