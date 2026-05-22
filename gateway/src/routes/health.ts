import type { FastifyInstance } from 'fastify';
import { supabaseAdmin } from '../lib/supabase.js';

export async function healthRoutes(fastify: FastifyInstance) {
  fastify.get('/health', async (_request, reply) => {
    // Check DB connectivity
    const { error } = await supabaseAdmin.from('tenants').select('id').limit(1);

    if (error) {
      fastify.log.error({ err: error.message }, 'health check: db unreachable');
      return reply.status(503).send({
        status: 'unhealthy',
        db: 'disconnected',
      });
    }

    return reply.send({
      status: 'healthy',
      db: 'connected',
      timestamp: new Date().toISOString(),
    });
  });
}
