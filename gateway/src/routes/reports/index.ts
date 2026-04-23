import type { FastifyInstance } from 'fastify';
import { supabaseAdmin } from '../../lib/supabase.js';
import { createAppError } from '../../types/index.js';

export async function reportsRoutes(fastify: FastifyInstance) {
  // GET /reports — user's own call reports, newest first
  fastify.get('/reports', async (request, reply) => {
    const { id: userId } = request.user;
    const query = request.query as { page?: string; limit?: string };
    const page = Math.max(1, parseInt(query.page ?? '1', 10));
    const limit = Math.min(parseInt(query.limit ?? '20', 10), 100);
    const offset = (page - 1) * limit;

    const { data, error, count } = await supabaseAdmin
      .from('call_reports')
      .select('*', { count: 'exact' })
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) throw createAppError('DB_ERROR', error.message, 500);

    return reply.send({ data, total: count ?? 0, page, limit });
  });

  // GET /reports/:id — single call report
  fastify.get('/reports/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const { id: userId } = request.user;

    const { data, error } = await supabaseAdmin
      .from('call_reports')
      .select('*')
      .eq('id', id)
      .eq('user_id', userId)
      .single();

    if (error || !data) throw createAppError('NOT_FOUND', 'Report not found', 404);

    return reply.send(data);
  });
}
