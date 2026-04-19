import fp from 'fastify-plugin';
import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { config } from '../config.js';
import { supabaseAdmin } from '../lib/supabase.js';
import type { UserRole } from '../types/index.js';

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

    let sub: string;
    try {
      const { payload } = await jwtVerify(token, JWKS);
      sub = payload.sub!;
    } catch {
      return reply.status(401).send({
        error: { code: 'UNAUTHORIZED', message: 'Invalid or expired token' },
      });
    }

    const { data: user } = await supabaseAdmin
      .from('users')
      .select('id, tenant_id, email, role, is_active')
      .eq('id', sub)
      .single();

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
      tenantId: user.tenant_id ?? 'platform',
      email: user.email,
      role: user.role as UserRole,
    };
  });
});
