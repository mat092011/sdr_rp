import type { FastifyInstance } from 'fastify';
import { sql } from 'kysely';
import { getDb } from '../../lib/db.js';
import { createAppError } from '../../types/index.js';
import { ROLES } from '../../lib/roles.js';
import { requireRole } from '../../plugins/guards.js';
import {
  summarizeQuality,
  compareQuality,
  type QualityEventRow,
} from '../../services/quality-metrics.service.js';
import { summarizeFeedback, type FeedbackRow } from '../../services/feedback.service.js';

// usage_daily.tokens_in / tokens_out are bigint, which pg returns as strings.
// These rows are sent straight to the frontend, which expects numbers.
function mapUsageDaily<T extends { tokens_in: unknown; tokens_out: unknown }>(row: T) {
  return { ...row, tokens_in: Number(row.tokens_in), tokens_out: Number(row.tokens_out) };
}

function isoDaysAgo(days: number): string {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export async function usageRoutes(fastify: FastifyInstance) {
  // GET /usage/summary — tenant's own usage summary
  fastify.get('/usage/summary', async (request, reply) => {
    const tenantId = request.user.tenantId;
    const today = new Date().toISOString().slice(0, 10);
    const thirtyDaysAgo = isoDaysAgo(30);

    let rows;
    try {
      rows = await getDb()
        .selectFrom('usage_daily')
        .selectAll()
        .where('tenant_id', '=', tenantId)
        .where('date', '>=', thirtyDaysAgo)
        .orderBy('date', 'asc')
        .execute();
    } catch (error) {
      throw createAppError('DB_ERROR', (error as Error).message, 500);
    }

    const data = rows.map(mapUsageDaily);
    const todayRow = data.find((d) => d.date === today);

    return reply.send({
      today: todayRow ?? null,
      last30Days: data,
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

    const db = getDb();
    let rowsQuery = db
      .selectFrom('usage_events')
      .selectAll()
      .where('tenant_id', '=', tenantId)
      .orderBy('created_at', 'desc')
      .limit(limit)
      .offset(offset);

    let countQuery = db
      .selectFrom('usage_events')
      .select((eb) => eb.fn.countAll().as('count'))
      .where('tenant_id', '=', tenantId);

    if (query.feature) {
      const feature = query.feature as 'generate' | 'research' | 'train';
      rowsQuery = rowsQuery.where('feature', '=', feature);
      countQuery = countQuery.where('feature', '=', feature);
    }

    let data;
    let totalRow;
    try {
      [data, totalRow] = await Promise.all([
        rowsQuery.execute(),
        countQuery.executeTakeFirstOrThrow(),
      ]);
    } catch (error) {
      throw createAppError('DB_ERROR', (error as Error).message, 500);
    }

    return reply.send({ data, total: Number(totalRow.count), page, limit });
  });

  // GET /usage/stats — all-time aggregated stats for the current user
  fastify.get('/usage/stats', async (request, reply) => {
    const tenantId = request.user.tenantId;
    const userId = request.user.id;

    // Count-only queries so the response stays O(1) regardless of how much
    // usage history the user has accumulated.
    const db = getDb();
    let calls;
    let emails;
    let successes;
    try {
      [calls, emails, successes] = await Promise.all([
        db
          .selectFrom('usage_events')
          .select((eb) => eb.fn.countAll().as('count'))
          .where('tenant_id', '=', tenantId)
          .where('user_id', '=', userId)
          .where('event_type', '=', 'call_completed')
          .executeTakeFirstOrThrow(),
        db
          .selectFrom('usage_events')
          .select((eb) => eb.fn.countAll().as('count'))
          .where('tenant_id', '=', tenantId)
          .where('user_id', '=', userId)
          .where('event_type', '=', 'email_generated')
          .executeTakeFirstOrThrow(),
        db
          .selectFrom('call_reports')
          .select((eb) => eb.fn.countAll().as('count'))
          .where('tenant_id', '=', tenantId)
          .where('user_id', '=', userId)
          .where('grade', 'in', ['A', 'B'])
          .executeTakeFirstOrThrow(),
      ]);
    } catch (error) {
      throw createAppError('DB_ERROR', (error as Error).message, 500);
    }

    return reply.send({
      totalCalls: Number(calls.count),
      successfulCalls: Number(successes.count),
      totalEmails: Number(emails.count),
    });
  });

  // GET /admin/usage — super-admin: all tenants usage
  fastify.get('/admin/usage', { preHandler: [requireRole(ROLES.SUPERADMIN)] }, async (_request, reply) => {
    const thirtyDaysAgo = isoDaysAgo(30);

    let rows;
    try {
      rows = await getDb()
        .selectFrom('usage_daily')
        // Replaces PostgREST's `tenants(name, slug, plan)` embedding.
        .leftJoin('tenants', 'tenants.id', 'usage_daily.tenant_id')
        .selectAll('usage_daily')
        .select([
          'tenants.name as joined_tenant_name',
          'tenants.slug as joined_tenant_slug',
          'tenants.plan as joined_tenant_plan',
        ])
        .where('usage_daily.date', '>=', thirtyDaysAgo)
        .orderBy('usage_daily.date', 'desc')
        .execute();
    } catch (error) {
      throw createAppError('DB_ERROR', (error as Error).message, 500);
    }

    const data = rows.map(
      ({ joined_tenant_name, joined_tenant_slug, joined_tenant_plan, ...row }) => ({
        ...mapUsageDaily(row),
        tenants: joined_tenant_name
          ? { name: joined_tenant_name, slug: joined_tenant_slug, plan: joined_tenant_plan }
          : null,
      }),
    );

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
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    let builder = getDb()
      .selectFrom('usage_events')
      .select(['feature', 'created_at', 'metadata'])
      .where('feature', 'in', ['generate', 'sequences'] as const)
      .where('created_at', '>=', since)
      .orderBy('created_at', 'desc')
      // Bounded so one busy tenant cannot make this query unbounded; the cap is
      // reported so a truncated window is never mistaken for a quiet one.
      .limit(5000);

    if (query.tenantId) builder = builder.where('tenant_id', '=', query.tenantId);

    let rows: QualityEventRow[];
    try {
      const records = await builder.execute();
      // created_at comes back as a Date; compareQuality splits the window by
      // sorting these lexicographically, which only works on ISO strings.
      rows = records.map((row) => ({
        feature: row.feature,
        created_at: row.created_at.toISOString(),
        // The quality metrics read free-form keys the typed metadata does not
        // declare (admissionStatus, hardViolations, …).
        metadata: row.metadata as Record<string, unknown>,
      }));
    } catch (error) {
      throw createAppError('DB_ERROR', (error as Error).message, 500);
    }

    // Seller feedback is the only human judgement in the set; everything else
    // above is the system assessing itself.
    let feedbackRows: FeedbackRow[] = [];
    try {
      let feedbackBuilder = getDb()
        .selectFrom('generation_feedback')
        .select(['action', 'edit_ratio', 'admission_status', 'evidence_level'])
        .where('created_at', '>=', since)
        .limit(5000);
      if (query.tenantId) feedbackBuilder = feedbackBuilder.where('tenant_id', '=', query.tenantId);
      feedbackRows = await feedbackBuilder.execute();
    } catch (feedbackError) {
      // A missing feedback table (migration not yet applied) must not take the
      // whole dashboard down — the pre-production metrics are still useful.
      request.log.warn({ err: feedbackError }, 'generate-quality: feedback query failed');
    }

    return reply.send({
      days,
      rowCount: rows.length,
      truncated: rows.length >= 5000,
      summary: summarizeQuality(rows),
      trend: compareQuality(rows),
      feedback: summarizeFeedback(feedbackRows),
    });
  });

  // GET /admin/latency — super-admin: p50/p95 of AI-stage timings (Phase 0 metrics)
  fastify.get('/admin/latency', { preHandler: [requireRole(ROLES.SUPERADMIN)] }, async (request, reply) => {
    const query = request.query as { days?: string };
    const parsed = parseInt(query.days ?? '7', 10);
    const days = Number.isNaN(parsed) ? 7 : Math.min(90, Math.max(1, parsed));

    try {
      const result = await sql<Record<string, unknown>>`
        SELECT * FROM public.latency_stats(${days}::int)
      `.execute(getDb());
      return reply.send({ days, rows: result.rows });
    } catch (error) {
      throw createAppError('DB_ERROR', (error as Error).message, 500);
    }
  });

  // GET /admin/tenants/:id/usage — detailed usage for one tenant
  fastify.get('/admin/tenants/:id/usage', { preHandler: [requireRole(ROLES.SUPERADMIN)] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const thirtyDaysAgo = isoDaysAgo(30);

    try {
      const rows = await getDb()
        .selectFrom('usage_daily')
        .selectAll()
        .where('tenant_id', '=', id)
        .where('date', '>=', thirtyDaysAgo)
        .orderBy('date', 'asc')
        .execute();
      return reply.send(rows.map(mapUsageDaily));
    } catch (error) {
      throw createAppError('DB_ERROR', (error as Error).message, 500);
    }
  });
}
