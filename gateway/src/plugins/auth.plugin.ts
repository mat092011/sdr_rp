import fp from 'fastify-plugin';
import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { config } from '../config.js';
import type { UserRole } from '../types/index.js';

interface SupabaseJwtPayload {
  sub: string;
  email: string;
  role?: string;
  tenant_id?: string;
  user_active?: boolean;
  aud?: string;
  exp?: number;
}

const JWKS = createRemoteJWKSet(
  new URL(`${config.SUPABASE_URL}/auth/v1/.well-known/jwks.json`),
);

export const authPlugin = fp(async (fastify: FastifyInstance) => {
  fastify.addHook('onRequest', async (request: FastifyRequest, reply: FastifyReply) => {
    if (request.url === '/health') return;

    const authHeader = request.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      return reply.status(401).send({
        error: { code: 'UNAUTHORIZED', message: 'Missing or invalid authorization header' },
      });
    }

    const token = authHeader.slice(7);

    let payload: SupabaseJwtPayload;
    try {
      const { payload: verified } = await jwtVerify(token, JWKS);
      payload = verified as unknown as SupabaseJwtPayload;
    } catch {
      return reply.status(401).send({
        error: { code: 'UNAUTHORIZED', message: 'Invalid or expired token' },
      });
    }

    if (payload.user_active === false) {
      return reply.status(401).send({
        error: { code: 'UNAUTHORIZED', message: 'User account has been deactivated' },
      });
    }

    if (!payload.tenant_id && payload.role !== 'superadmin') {
      return reply.status(401).send({
        error: {
          code: 'UNAUTHORIZED',
          message: 'Token missing tenant context. Ensure your account is linked to a tenant.',
        },
      });
    }

    request.user = {
      id: payload.sub,
      tenantId: payload.tenant_id ?? 'platform',
      email: payload.email ?? '',
      role: (payload.role as UserRole) ?? 'user',
    };
  });
});
