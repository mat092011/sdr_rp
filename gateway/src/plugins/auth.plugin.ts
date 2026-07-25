import fp from 'fastify-plugin';
import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { config } from '../config.js';
import { supabaseAdmin } from '../lib/supabase.js';
import { createTtlCache } from '../lib/cache.js';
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
    // Vendor webhooks carry no Supabase JWT; they authenticate with a shared
    // secret checked in the route. tenantPlugin then skips because request.user
    // is never set here.
    if (request.url.startsWith('/webhooks/')) return;
    // Public one-click unsubscribe links — authenticated by a signed HMAC token
    // in the URL, not a JWT (see routes/unsubscribe.ts).
    if (request.url.startsWith('/u/')) return;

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
      const { data } = await supabaseAdmin
        .from('users')
        .select('id, tenant_id, email, role, is_active')
        .eq('id', sub)
        .single();
      if (data) {
        user = data as CachedUser;
        userCache.set(sub, user);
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
