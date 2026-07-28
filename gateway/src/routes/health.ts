import type { FastifyInstance } from 'fastify';
import { sql } from 'kysely';
import { getDb } from '../lib/db.js';

export async function healthRoutes(fastify: FastifyInstance) {
  fastify.get('/health', async (_request, reply) => {
    // Check DB connectivity
    try {
      await sql`select 1`.execute(getDb());
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      fastify.log.error({ err: message }, 'health check: db unreachable');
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
