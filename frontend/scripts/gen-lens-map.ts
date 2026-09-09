/**
 * Generates the refraction displacement map behind the mode pill's glass.
 *
 * WHAT IT IS. `feDisplacementMap` reads a second image and treats each pixel's
 * red and green channels as "reach this far left/right and up/down for the
 * colour you should actually paint here". Feed it a map whose offsets follow a
 * lens and the backdrop genuinely bends at the rim — which is the difference
 * between liquid glass and a blurred rectangle. `backdrop-filter: blur()` cannot
 * do this at any radius: blur averages, it does not displace.
 *
 * HOW THE NUMBERS COME OUT. For every pixel: distance to the nearest edge of a
 * rounded rectangle and the inward normal; that distance mapped across a convex
 * bevel (`y = √(1-(1-x)²)`); the bevel's slope by central difference; and the ray
 * bent through it by Snell's law at n=1.5, which is ordinary crown glass. The
 * displacement is the tangent of the deflection, so it peaks at the rim and
 * falls to exactly zero across the flat middle — a real lens does nothing to
 * what is behind its centre, and a map that displaces there looks like a smear.
 *
 * WHY IT IS CHECKED IN RATHER THAN BUILT. It depends on nothing but these
 * constants, it is 3 KB, and a build step for one static asset is a build step
 * to maintain. Re-run when the pill's proportions change:
 *
 *     bun scripts/gen-lens-map.ts > src/components/ui/modePillLens.ts
 *
 * 128×48 is authored size, not display size: `feImage` stretches it to whatever
 * the pill measures, and the map is smooth enough that the interpolation costs
 * nothing. It is a quarter of the pixels of a 256×96 version and looks identical.
 */
import { deflateSync } from 'node:zlib';

const W = 128;
const H = 48;
const BEVEL = 8;   // px of curved edge before the flat centre
const RADIUS = 22; // corner radius at the authored size
const N_AIR = 1.0;
const N_GLASS = 1.5;

/** Distance to the nearest edge of the rounded rect, plus the inward normal. */
function edge(x: number, y: number): [number, number, number] {
  const cx = W / 2;
  const cy = H / 2;
  const dx = Math.abs(x - cx);
  const dy = Math.abs(y - cy);
  const kx = cx - RADIUS;
  const ky = cy - RADIUS;
  let dist: number;
  let nx: number;
  let ny: number;
  if (dx > kx && dy > ky) {
    const vx = dx - kx;
    const vy = dy - ky;
    const d = Math.hypot(vx, vy);
    dist = RADIUS - d;
    nx = d > 1e-6 ? -vx / d : 0;
    ny = d > 1e-6 ? -vy / d : 0;
  } else if (cx - dx < cy - dy) {
    dist = cx - dx;
    nx = -1;
    ny = 0;
  } else {
    dist = cy - dy;
    nx = 0;
    ny = -1;
  }
  return [dist, x < cx ? -nx : nx, y < cy ? -ny : ny];
}

/** Glass thickness across the bevel, t in [0,1] from the edge inward. */
const surface = (t: number) => Math.sqrt(Math.max(0, 1 - (1 - t) ** 2));

/** How far the refracted ray lands from where it entered. */
function deflection(t: number): number {
  if (t >= 1) return 0;
  const d = 1e-3;
  const slope = (surface(Math.min(1, t + d)) - surface(Math.max(0, t - d))) / (2 * d);
  const theta1 = Math.atan(slope);
  const s = (N_AIR / N_GLASS) * Math.sin(theta1);
  if (Math.abs(s) > 1) return 0;
  return Math.tan(theta1 - Math.asin(s));
}

const cells: [number, number][] = [];
let peak = 0;
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const [dist, nx, ny] = edge(x + 0.5, y + 0.5);
    const m = deflection(Math.min(1, Math.max(0, dist / BEVEL)));
    if (m > peak) peak = m;
    cells.push([nx * m, ny * m]);
  }
}

// Normalised so the strongest deflection lands on the channel maximum; the SVG's
// `scale` attribute then sets how many pixels that maximum is worth.
const k = peak ? 127 / peak : 0;
const raw = Buffer.alloc(H * (1 + W * 3));
let p = 0;
let i = 0;
for (let y = 0; y < H; y++) {
  raw[p++] = 0; // PNG filter type: none
  for (let x = 0; x < W; x++) {
    const [ox, oy] = cells[i++];
    raw[p++] = Math.max(0, Math.min(255, Math.round(128 + ox * k)));
    raw[p++] = Math.max(0, Math.min(255, Math.round(128 + oy * k)));
    raw[p++] = 128;
  }
}

function crc32(buf: Buffer): number {
  let c = ~0;
  for (const b of buf) {
    c ^= b;
    for (let j = 0; j < 8; j++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}
function chunk(tag: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(tag, 'latin1'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(W, 0);
ihdr.writeUInt32BE(H, 4);
ihdr[8] = 8; // bit depth
ihdr[9] = 2; // colour type: truecolour
const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk('IHDR', ihdr),
  chunk('IDAT', deflateSync(raw, { level: 9 })),
  chunk('IEND', Buffer.alloc(0)),
]);

process.stdout.write(`/**
 * Generated — do not edit. \`bun scripts/gen-lens-map.ts > src/components/ui/modePillLens.ts\`
 *
 * A ${W}×${H} displacement map for the mode pill's lens: red carries the x offset
 * and green the y offset, both around a neutral 128, derived by refracting a ray
 * through a convex bevel with Snell's law. Read the generator for why each number
 * is what it is. ${png.length} bytes of PNG.
 */
export const MODE_PILL_LENS =
  'data:image/png;base64,${png.toString('base64')}';
`);
