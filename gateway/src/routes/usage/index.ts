import type { FastifyInstance } from 'fastify';
import { supabaseAdmin } from '../../lib/supabase.js';
import { createAppError } from '../../types/index.js';

export async function usageRoutes(fastify: FastifyInstance) {
  // GET /usage/summary — tenant's own usage summary
  fastify.get('/usage/summary', async (request, reply) => {
    const tenantId = request.user.tenantId;
    const today = new Date().toISOString().slice(0, 10);
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);

    const { data, error } = await supabaseAdmin
      .from('usage_daily')
      .select('*')
      .eq('tenant_id', tenantId)
      .gte('date', thirtyDaysAgo)
      .order('date', { ascending: true });

    if (error) throw createAppError('DB_ERROR', error.message, 500);

    const todayRow = data?.find((d: { date: string }) => d.date === today);

    return reply.send({
      today: todayRow ?? null,
      last30Days: data ?? [],
      demoLimits: request.tenant.plan === 'demo' ? request.tenant.demoLimits : null,
    });
  });

  // GET /usage/events — paginated event log
  fastify.get('/usage/events', async (request, reply) => {
    const tenantId = request.user.tenantId;
    const query = request.query as { page?: string; limit?: string; feature?: string };
    const page = parseInt(query.page ?? '1', 10);
    const limit = Math.min(parseInt(query.limit ?? '50', 10), 100);
    const offset = (page - 1) * limit;

    let q = supabaseAdmin
      .from('usage_events')
      .select('*', { count: 'exact' })
      .eq('tenant_id', tenantId)
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (query.feature) {
      q = q.eq('feature', query.feature);
    }

    const { data, error, count } = await q;
    if (error) throw createAppError('DB_ERROR', error.message, 500);

    return reply.send({ data, total: count, page, limit });
  });

  // GET /admin/usage — super-admin: all tenants usage
  fastify.get('/admin/usage', async (request, reply) => {
    if (request.user.role !== 'superadmin') {
      throw createAppError('FORBIDDEN', 'Super-admin access required', 403);
    }

    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);

    const { data, error } = await supabaseAdmin
      .from('usage_daily')
      .select('*, tenants(name, slug, plan)')
      .gte('date', thirtyDaysAgo)
      .order('date', { ascending: false });

    if (error) throw createAppError('DB_ERROR', error.message, 500);
    return reply.send(data);
  });

  // GET /admin/tenants/:id/usage — detailed usage for one tenant
  fastify.get('/admin/tenants/:id/usage', async (request, reply) => {
    if (request.user.role !== 'superadmin') {
      throw createAppError('FORBIDDEN', 'Super-admin access required', 403);
    }

    const { id } = request.params as { id: string };
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);

    const { data, error } = await supabaseAdmin
      .from('usage_daily')
      .select('*')
      .eq('tenant_id', id)
      .gte('date', thirtyDaysAgo)
      .order('date', { ascending: true });

    if (error) throw createAppError('DB_ERROR', error.message, 500);
    return reply.send(data);
  });
}
