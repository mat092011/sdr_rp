/**
 * Serves `dist/` with the same resolution order as the production Caddyfile
 * (`try_files {path} {path}/index.html /app.html`), so the prerendered pages and the
 * SPA fallback can be checked locally before a deploy.
 *
 *   bun scripts/serve-dist.ts        # http://localhost:4173
 */
import { existsSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIST = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const PORT = Number(process.env.PORT ?? 4173);

function resolveFile(pathname: string): string {
  const direct = join(DIST, pathname);
  if (existsSync(direct) && statSync(direct).isFile()) return direct;
  const index = join(DIST, pathname, 'index.html');
  if (existsSync(index)) return index;
  return join(DIST, 'app.html');
}

Bun.serve({
  port: PORT,
  fetch(req) {
    const { pathname } = new URL(req.url);
    return new Response(Bun.file(resolveFile(decodeURIComponent(pathname))));
  },
});

console.log(`serving dist/ on http://localhost:${PORT} (Caddy try_files semantics)`);
