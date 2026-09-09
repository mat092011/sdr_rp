/**
 * The delivery render.
 *
 * Four scenes → WebM (VP9), MP4 (H.264) and a WebP poster, straight into
 * `frontend/public/features/`. Those three files per feature are the only things
 * this workspace produces that are committed and that reach the server; the
 * masters, the bundle and Chromium stay in `out/` and `node_modules/`, both
 * gitignored.
 *
 * TWO RENDERS RATHER THAN ONE MASTER PLUS FFMPEG. The brief's pipeline ends with
 * ffmpeg as the delivery encoder, and that is the right shape when the source is
 * a screen capture: one intermediate, then two transcodes. Here the source is a
 * DOM, so every encode can go back to it — a VP9 file made from the frames
 * themselves is strictly better than one made from an H.264 intermediate, and it
 * costs a second pass over a four-second clip. ffmpeg still does the one thing
 * Remotion does not: `-movflags +faststart`, so the MP4's index sits at the front
 * and the browser can start playing before the file has finished arriving.
 *
 * SCALE 2. The card is 800 CSS px wide and the type inside it is the product's
 * own 13px; on a retina screen a 1:1 file would be soft exactly where the whole
 * point is legibility.
 */
import { bundle } from '@remotion/bundler';
import { selectComposition, renderMedia, renderStill } from '@remotion/renderer';
import { webpackOverride } from '../webpack-override.mjs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const run = promisify(execFile);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const TMP = path.join(ROOT, 'out', 'masters');
const PUBLIC = path.resolve(ROOT, '..', 'frontend', 'public', 'features');

/** The frame the poster is taken from: the result, held and complete. */
const POSTER_FRAME = 110;
const ALL_FEATURES = ['calls', 'report', 'research', 'generate'];

/**
 * `node scripts/render.mjs report` renders one scene; no arguments render all
 * four, which is what the `render` script does and what ships.
 *
 * A full pass is eight compositions through two encoders each, and a four-second
 * 1600 × 954 clip is not quick. When the thing being checked is one scene's
 * motion, re-rendering the other three is minutes spent producing files nobody
 * looked at — long enough that a change gets verified once rather than after
 * every adjustment, which is the wrong way round.
 */
const only = process.argv.slice(2);
const unknown = only.filter((f) => !ALL_FEATURES.includes(f));
if (unknown.length) {
  console.error(`unknown feature(s): ${unknown.join(', ')}\nknown: ${ALL_FEATURES.join(', ')}`);
  process.exit(1);
}
const FEATURES = only.length ? only : ALL_FEATURES;

/**
 * Two cuts per feature.
 *
 * The wide one is composed at 800 × 477 and rendered at 2× for retina. The
 * phone's is composed at 380 × 190 — the size it is actually seen at — and
 * rendered at 3×, because 340 CSS px on a DPR-3 screen is 1020 device pixels and
 * 380 × 3 covers it. Scaling the wide cut down instead puts the app's 13px type
 * at 5.5px; that measurement is in `timing.ts`.
 */
const CUTS = [
  { suffix: '', scale: 2 },
  { suffix: '-narrow', scale: 3 },
];

const bundleLocation = await bundle({
  entryPoint: path.join(ROOT, 'src', 'index.ts'),
  webpackOverride,
  onProgress: (p) => process.stdout.write(`\rbundling ${p}%   `),
});
process.stdout.write('\rbundled            \n');

await fs.mkdir(TMP, { recursive: true });
await fs.mkdir(PUBLIC, { recursive: true });

const sizes = [];

/** One line per ten percent — a progress bar in a log file is just noise. */
const seen = new Map();
const tick = (label, progress) => {
  const step = Math.floor(progress * 10);
  if (seen.get(label) === step) return;
  seen.set(label, step);
  process.stdout.write(`${label} ${step * 10}% `);
};

for (const feature of FEATURES) {
  for (const cut of CUTS) {
  const id = `${feature}${cut.suffix}`;
  const composition = await selectComposition({ serveUrl: bundleLocation, id });
  const base = `cta-${id}`;

  const webm = path.join(PUBLIC, `${base}.webm`);
  await renderMedia({
    composition,
    serveUrl: bundleLocation,
    codec: 'vp9',
    outputLocation: webm,
    scale: cut.scale,
    // No audio track at all: these autoplay muted, and an empty track is bytes
    // plus one more thing for a browser to decide about.
    muted: true,
    crf: 32,
    onProgress: ({ progress }) => tick(`${id} webm`, progress),
  });

  const mp4raw = path.join(TMP, `${base}.mp4`);
  await renderMedia({
    composition,
    serveUrl: bundleLocation,
    codec: 'h264',
    outputLocation: mp4raw,
    scale: cut.scale,
    muted: true,
    crf: 20,
    onProgress: ({ progress }) => tick(`${id} mp4 `, progress),
  });

  const mp4 = path.join(PUBLIC, `${base}.mp4`);
  await run('ffmpeg', ['-loglevel', 'error', '-y', '-i', mp4raw, '-c', 'copy', '-movflags', '+faststart', mp4]);

  const poster = path.join(PUBLIC, `${base}-poster.webp`);
  await renderStill({
    composition,
    serveUrl: bundleLocation,
    output: poster,
    frame: POSTER_FRAME,
    scale: cut.scale,
    imageFormat: 'webp',
    overwrite: true,
  });

  const kb = async (f) => Math.round((await fs.stat(f)).size / 1024);
  sizes.push({ cut: id, webm: await kb(webm), mp4: await kb(mp4), poster: await kb(poster) });
  process.stdout.write(`\r${id} done                    \n`);
  }
}

console.table(sizes);
console.log(`\n→ ${path.relative(path.resolve(ROOT, '..'), PUBLIC)}`);
