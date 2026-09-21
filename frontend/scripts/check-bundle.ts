/**
 * Reports the critical-path JavaScript of each prerendered page.
 *
 * "Critical path" is every script the page's own HTML references — the entry plus
 * whatever the prerender preloaded for that route — gzipped at level 9. Chunks
 * fetched later by a `lazy()` route or by `loadLanguage` are not counted: nothing
 * on screen waits for them.
 *
 * It warns and exits 0 rather than failing the build (decision D3b, 2026-09-21).
 * That is a deliberate trade: this repo has no CI, so the build is the only gate
 * that runs on every deploy, and a budget that only warns can be walked past
 * without anyone noticing. The number is therefore read during the Phase 8 sweep
 * rather than trusted to hold by itself.
 */
import { readdir, readFile, stat } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const DIST = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist');

/** Landing critical JS, gzipped. Set 2026-09-21 after the Stage 1 diagnosis. */
const BUDGET_KB = 200;

async function htmlFiles(dir: string, found: string[] = []): Promise<string[]> {
  for (const name of await readdir(dir)) {
    const full = join(dir, name);
    if ((await stat(full)).isDirectory()) await htmlFiles(full, found);
    else if (name.endsWith('.html')) found.push(full);
  }
  return found;
}

async function gzippedJs(html: string): Promise<number> {
  const refs = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+\.js)"/g)].map((m) => m[1]);
  let total = 0;
  for (const ref of [...new Set(refs)]) {
    try {
      total += gzipSync(await readFile(join(DIST, ref)), { level: 9 }).byteLength;
    } catch {
      // A reference the build did not emit is the prerender's problem, not this
      // script's; it must not turn a size report into a build failure.
    }
  }
  return total;
}

const pages = (await htmlFiles(DIST)).sort();

/**
 * KB here is 1000 bytes, not 1024, to match the figures recorded in
 * `designes/REDESIGN_COMPLETION_PLAN.md`. The two conventions differ by about 2%,
 * which is enough to make a build look under budget against a plan that says it is
 * over.
 */
const kb = (bytes: number) => bytes / 1000;

const sizes = new Map<string, number>();
for (const file of pages) {
  const page = file.slice(DIST.length).replace(/\/index\.html$/, '') || '/';
  sizes.set(page, kb(await gzippedJs(await readFile(file, 'utf8'))));
}

// The landing in each locale, which is what the budget was set against. The
// non-English pages carry their own dictionary chunk, so they run ~30 KB heavier
// than English by design.
for (const page of ['/', '/de', '/ru', '/uk']) {
  const size = sizes.get(page);
  if (size !== undefined) console.log(`bundle: ${page.padEnd(4)} ${size.toFixed(1)} KB gz`);
}

const worst = [...sizes].sort((a, b) => b[1] - a[1])[0];
if (worst && worst[1] > BUDGET_KB) {
  console.warn(
    `\nbundle: over budget — ${worst[0]} ships ${worst[1].toFixed(1)} KB gz of critical JS, ` +
      `budget ${BUDGET_KB} KB.\n`,
  );
} else if (worst) {
  console.log(`bundle: worst page ${worst[0]} at ${worst[1].toFixed(1)} KB gz, budget ${BUDGET_KB} KB`);
}
