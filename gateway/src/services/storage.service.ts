import { createHmac, timingSafeEqual } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { dirname, join, normalize, sep } from 'node:path';
import { config } from '../config.js';

// Local replacement for the Supabase Storage 'problem-screenshots' bucket.
// Files live outside the git checkout so deploys never touch them.
const SCREENSHOT_SUBDIR = 'problem-screenshots';

/** Matches the previous Supabase signed-URL lifetime. */
export const SIGNED_URL_TTL_SECONDS = 3600;

function screenshotRoot(): string {
  return normalize(join(config.UPLOADS_DIR, SCREENSHOT_SUBDIR));
}

/**
 * Resolve a stored relative path ("<tenantId>/<reportId>.png") to an absolute
 * path, rejecting anything that escapes the screenshot root.
 */
function resolveScreenshotPath(relativePath: string): string {
  const root = screenshotRoot();
  const target = normalize(join(root, relativePath));
  if (target !== root && !target.startsWith(root + sep)) {
    throw new Error('Invalid screenshot path');
  }
  return target;
}

export async function saveScreenshot(relativePath: string, buffer: Buffer): Promise<void> {
  const target = resolveScreenshotPath(relativePath);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, buffer);
}

export async function removeScreenshot(relativePath: string): Promise<void> {
  try {
    await unlink(resolveScreenshotPath(relativePath));
  } catch (error) {
    // Already gone is fine; anything else is worth surfacing in the log.
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
}

export function openScreenshot(relativePath: string): NodeJS.ReadableStream {
  return createReadStream(resolveScreenshotPath(relativePath));
}

function signature(relativePath: string, expiresAt: number): string {
  return createHmac('sha256', config.ENCRYPTION_KEY)
    .update(`${relativePath}|${expiresAt}`)
    .digest('hex');
}

/**
 * Build a signed, path-only URL. The browser loads screenshots via <img src>,
 * which cannot carry an Authorization header, so access is proven by the
 * signature instead — the same trade-off Supabase's signed URLs made.
 * The frontend prefixes this with the gateway origin.
 */
export function signScreenshotUrl(relativePath: string): string {
  const expiresAt = Math.floor(Date.now() / 1000) + SIGNED_URL_TTL_SECONDS;
  const params = new URLSearchParams({
    path: relativePath,
    exp: String(expiresAt),
    sig: signature(relativePath, expiresAt),
  });
  return `/problem-reports/screenshot?${params.toString()}`;
}

export function verifyScreenshotUrl(
  relativePath: string,
  exp: string,
  sig: string,
): boolean {
  const expiresAt = Number(exp);
  if (!Number.isFinite(expiresAt) || expiresAt < Math.floor(Date.now() / 1000)) return false;

  const expected = Buffer.from(signature(relativePath, expiresAt));
  const provided = Buffer.from(sig);
  if (expected.length !== provided.length) return false;
  return timingSafeEqual(expected, provided);
}

export function screenshotContentType(relativePath: string): string {
  return relativePath.endsWith('.png') ? 'image/png' : 'image/jpeg';
}
