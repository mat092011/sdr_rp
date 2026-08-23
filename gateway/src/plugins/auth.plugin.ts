import fp from 'fastify-plugin';
import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { createTtlCache } from '../lib/cache.js';
import { auth } from '../lib/auth.js';
import { getDb } from '../lib/db.js';
import type { UserRole } from '../types/index.js';

interface CachedUser {
  id: string;
  tenant_id: string | null;
  email: string;
  role: string;
  is_active: boolean;
}

// Keyed by auth user id; TTL 45 s — short enough that role/deactivation changes apply quickly.
export const userCache = createTtlCache<string, CachedUser>(45_000);

/** Exported so a test can assert the set has not quietly grown (see invite-preview.test.ts). */
export const PUBLIC_INVITE_ROUTES = new Set(['/invites/preview', '/invites/name']);

export const authPlugin = fp(async (fastify: FastifyInstance) => {
  fastify.addHook('onRequest', async (request: FastifyRequest, reply: FastifyReply) => {
    if (request.url === '/health') return;
    // The prompts repo's CI gate reads this to validate against the contract the target
    // environment actually runs. A GitHub runner has no session cookie, and the payload is
    // variable names and size limits — no prompt text, no credentials.
    if (request.url === '/prompt-contract') return;
    // Better Auth's own endpoints (sign-in, sign-out, reset, magic link) must stay open,
    // otherwise logging in would require being logged in.
    if (request.url.startsWith('/api/auth')) return;
    // Screenshots are loaded by <img src>, which cannot carry a session cookie on a
    // cross-origin request; that route authenticates via its own HMAC signature instead.
    if (request.url.startsWith('/problem-reports/screenshot')) return;
    // The client application form lives on the public marketing pages, so whoever
    // submits it has no account by definition. Gated by method rather than by path:
    // reading and triaging those leads on the same URL stays super-admin only.
    if (request.method === 'POST' && request.url === '/lead-applications') return;
    // The accept-invite page names the workspace you are joining and collects the invitee's
    // own name, and it is reached by definition without a session — it is where the invitee
    // sets the password that gets them one. The one-time token in the body is the credential;
    // see invite.service.ts. Listed rather than matched on a `/invites/` prefix, so a route
    // added there later is private until someone decides otherwise.
    if (request.method === 'POST' && PUBLIC_INVITE_ROUTES.has(request.url)) return;

    // Session lives in an httpOnly cookie; Better Auth validates it from the signed
    // cookie cache, so this is not a DB round-trip on every request.
    const headers = new Headers();
    for (const [key, value] of Object.entries(request.headers)) {
      if (value === undefined) continue;
      if (Array.isArray(value)) value.forEach((v) => headers.append(key, v));
      else headers.append(key, value);
    }

    let sub: string;
    try {
      const session = await auth.api.getSession({ headers });
      if (!session?.user?.id) {
        return reply.status(401).send({
          error: { code: 'UNAUTHORIZED', message: 'Invalid or expired session' },
        });
      }
      sub = session.user.id;
    } catch {
      return reply.status(401).send({
        error: { code: 'UNAUTHORIZED', message: 'Invalid or expired session' },
      });
    }

    let user = userCache.get(sub);
    if (!user) {
      try {
        const data = await getDb()
          .selectFrom('users')
          .select(['id', 'tenant_id', 'email', 'role', 'is_active'])
          .where('id', '=', sub)
          .executeTakeFirstOrThrow();
        user = data;
        userCache.set(sub, user);
      } catch {
        // Preserve the existing lookup behavior: a failed lookup is treated as no user.
      }
    }

    if (!user) {
      return reply.status(401).send({
        error: { code: 'UNAUTHORIZED', message: 'User not found' },
      });
    }

    if (!user.is_active) {
      return reply.status(401).send({
        error: { code: 'UNAUTHORIZED', message: 'User account has been deactivated' },
      });
    }

    request.user = {
      id: user.id,
      tenantId: user.tenant_id,
      email: user.email,
      role: user.role as UserRole,
    };
  });
});
