/**
 * The approval contact sheet.
 *
 * Renders four frames of each scene — one per beat that has a picture — plus the
 * dark twin of one of them, at 2× so the type can be judged at the density a
 * retina screen will show it. These are the frames the composition is signed off
 * on; nothing is encoded until they are.
 *
 * Node rather than the CLI, because `remotion still` bundles once per invocation
 * and there are seventeen of them here: bundling once and rendering in a loop
 * takes about a fifth of the time and, more to the point, guarantees every frame
 * in the sheet came out of the same bundle.
 */
import { bundle } from '@remotion/bundler';
import { selectComposition, renderStill } from '@remotion/renderer';
import { webpackOverride } from '../webpack-override.mjs';
import path from 'node:path';
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const OUT = path.join(ROOT, 'out', 'stills');

/** Kept in step with `src/timing.ts` by hand — this file cannot import TS. */
const FRAMES = { action: 12, response: 42, result: 84, hold: 119 };
const IDS = ['calls', 'report', 'research', 'generate', 'calls-dark'];

const bundleLocation = await bundle({
  entryPoint: path.join(ROOT, 'src', 'index.ts'),
  webpackOverride,
  onProgress: (p) => process.stdout.write(`\rbundling ${p}%   `),
});
process.stdout.write('\rbundled            \n');

await fs.mkdir(OUT, { recursive: true });

for (const id of IDS) {
  const composition = await selectComposition({ serveUrl: bundleLocation, id });
  for (const [beat, frame] of Object.entries(FRAMES)) {
    const output = path.join(OUT, `${id}-${beat}.png`);
    await renderStill({
      composition,
      serveUrl: bundleLocation,
      output,
      frame,
      scale: 2,
      imageFormat: 'png',
      overwrite: true,
    });
    console.log(`${id} @ ${beat} (frame ${frame}) → ${path.relative(ROOT, output)}`);
  }
}

console.log(`\n${IDS.length * Object.keys(FRAMES).length} stills in ${path.relative(ROOT, OUT)}`);
