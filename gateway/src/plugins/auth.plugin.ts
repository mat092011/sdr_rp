import fp from 'fastify-plugin';
import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { config } from '../config.js';
import { createTtlCache } from '../lib/cache.js';
import { getDb } from '../lib/db.js';
import type { UserRole } from '../types/index.js';

interface CachedUser {
  id: string;
  tenant_id: string | null;
  email: string;
  role: string;
  is_active: boolean;
}

// Keyed by JWT sub; TTL 45 s — short enough that role/deactivation changes apply quickly.
export const userCache = createTtlCache<string, CachedUser>(45_000);

const JWKS = createRemoteJWKSet(
  new URL(`${config.SUPABASE_URL}/auth/v1/.well-known/jwks.json`),
);

export const authPlugin = fp(async (fastify: FastifyInstance) => {
  fastify.addHook('onRequest', async (request: FastifyRequest, reply: FastifyReply) => {
    if (request.url === '/health') return;
    // Screenshots are loaded by <img src>, which cannot carry a bearer token;
    // that route authenticates via its own HMAC signature instead.
    if (request.url.startsWith('/problem-reports/screenshot')) return;

    const authHeader = request.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      return reply.status(401).send({
        error: { code: 'UNAUTHORIZED', message: 'Missing or invalid authorization header' },
      });
    }

    const token = authHeader.slice(7);

    let sub: string;
    try {
      const { payload } = await jwtVerify(token, JWKS);
      sub = payload.sub!;
    } catch {
      return reply.status(401).send({
        error: { code: 'UNAUTHORIZED', message: 'Invalid or expired token' },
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
