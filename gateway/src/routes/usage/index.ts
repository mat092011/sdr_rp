import type { FastifyInstance } from 'fastify';
import { supabaseAdmin } from '../../lib/supabase.js';
import { createAppError } from '../../types/index.js';
import { ROLES } from '../../lib/roles.js';
import { requireRole } from '../../plugins/guards.js';
import {
  summarizeQuality,
  compareQuality,
  type QualityEventRow,
} from '../../services/quality-metrics.service.js';
import { summarizeFeedback, type FeedbackRow } from '../../services/feedback.service.js';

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

  // GET /usage/stats — all-time aggregated stats for the current user
  fastify.get('/usage/stats', async (request, reply) => {
    const tenantId = request.user.tenantId;
    const userId = request.user.id;

    // Count-only queries (head: true) so response size stays O(1) regardless of
    // how much usage history the user has accumulated.
    const [callsResult, emailsResult, successResult] = await Promise.all([
      supabaseAdmin
        .from('usage_events')
        .select('id', { count: 'exact', head: true })
        .eq('tenant_id', tenantId)
        .eq('user_id', userId)
        .eq('event_type', 'call_completed'),
      supabaseAdmin
        .from('usage_events')
        .select('id', { count: 'exact', head: true })
        .eq('tenant_id', tenantId)
        .eq('user_id', userId)
        .eq('event_type', 'email_generated'),
      supabaseAdmin
        .from('call_reports')
        .select('id', { count: 'exact', head: true })
        .eq('tenant_id', tenantId)
        .eq('user_id', userId)
        .in('grade', ['A', 'B']),
    ]);

    if (callsResult.error) throw createAppError('DB_ERROR', callsResult.error.message, 500);
    if (emailsResult.error) throw createAppError('DB_ERROR', emailsResult.error.message, 500);
    if (successResult.error) throw createAppError('DB_ERROR', successResult.error.message, 500);

    const totalCalls = callsResult.count ?? 0;
    const totalEmails = emailsResult.count ?? 0;
    const successfulCalls = successResult.count ?? 0;

    return reply.send({ totalCalls, successfulCalls, totalEmails });
  });

  // GET /admin/usage — super-admin: all tenants usage
  fastify.get('/admin/usage', { preHandler: [requireRole(ROLES.SUPERADMIN)] }, async (request, reply) => {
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

  /**
   * GET /admin/generate-quality — super-admin: segmented generation quality.
   *
   * Reports admission, evidence, capability/proof fit and validator violations
   * separately rather than as one pass rate: an aggregate mixing sendable cases
   * with deliberately-suppressed ones hides both how good the copy is and
   * whether suppression is working.
   */
  fastify.get('/admin/generate-quality', { preHandler: [requireRole(ROLES.SUPERADMIN)] }, async (request, reply) => {
    const query = request.query as { days?: string; tenantId?: string };
    const parsed = parseInt(query.days ?? '7', 10);
    const days = Number.isNaN(parsed) ? 7 : Math.min(90, Math.max(1, parsed));
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

    let builder = supabaseAdmin
      .from('usage_events')
      .select('feature, created_at, metadata')
      .in('feature', ['generate', 'sequences'])
      .gte('created_at', since)
      .order('created_at', { ascending: false })
      // Bounded so one busy tenant cannot make this query unbounded; the cap is
      // reported so a truncated window is never mistaken for a quiet one.
      .limit(5000);

    if (query.tenantId) builder = builder.eq('tenant_id', query.tenantId);

    const { data, error } = await builder;
    if (error) throw createAppError('DB_ERROR', error.message, 500);

    const rows = (data ?? []) as QualityEventRow[];

    // Seller feedback is the only human judgement in the set; everything else
    // above is the system assessing itself.
    let feedbackBuilder = supabaseAdmin
      .from('generation_feedback')
      .select('action, edit_ratio, admission_status, evidence_level')
      .gte('created_at', since)
      .limit(5000);
    if (query.tenantId) feedbackBuilder = feedbackBuilder.eq('tenant_id', query.tenantId);

    const { data: feedbackData, error: feedbackError } = await feedbackBuilder;
    // A missing feedback table (migration not yet applied) must not take the
    // whole dashboard down — the pre-production metrics are still useful.
    if (feedbackError) {
      request.log.warn({ err: feedbackError }, 'generate-quality: feedback query failed');
    }

    return reply.send({
      days,
      rowCount: rows.length,
      truncated: rows.length >= 5000,
      summary: summarizeQuality(rows),
      trend: compareQuality(rows),
      feedback: summarizeFeedback((feedbackData ?? []) as FeedbackRow[]),
    });
  });

  // GET /admin/latency — super-admin: p50/p95 of AI-stage timings (Phase 0 metrics)
  fastify.get('/admin/latency', { preHandler: [requireRole(ROLES.SUPERADMIN)] }, async (request, reply) => {
    const query = request.query as { days?: string };
    const parsed = parseInt(query.days ?? '7', 10);
    const days = Number.isNaN(parsed) ? 7 : Math.min(90, Math.max(1, parsed));

    const { data, error } = await supabaseAdmin.rpc('latency_stats', { days });
    if (error) throw createAppError('DB_ERROR', error.message, 500);
    return reply.send({ days, rows: data ?? [] });
  });

  // GET /admin/tenants/:id/usage — detailed usage for one tenant
  fastify.get('/admin/tenants/:id/usage', { preHandler: [requireRole(ROLES.SUPERADMIN)] }, async (request, reply) => {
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
