import type { FastifyInstance } from 'fastify';
import { sql } from 'kysely';
import { getDb } from '../../lib/db.js';
import { createAppError } from '../../types/index.js';
import { ROLES } from '../../lib/roles.js';
import { requireRole } from '../../plugins/guards.js';
import { aggregateQuality, aggregateFeedback } from '../../services/quality-metrics.query.js';
import { summarizeFeedback } from '../../services/feedback.service.js';

// usage_daily.tokens_in / tokens_out are bigint and cost_usd is numeric, all of which pg returns as
// strings. These rows are sent straight to the frontend, which expects numbers.
function mapUsageDaily<T extends { tokens_in: unknown; tokens_out: unknown; cost_usd?: unknown }>(row: T) {
  return {
    ...row,
    tokens_in: Number(row.tokens_in),
    tokens_out: Number(row.tokens_out),
    cost_usd: Number(row.cost_usd ?? 0),
  };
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

  /**
   * GET /usage/activity — the signed-in user's whole daily activity history.
   *
   * Backs the dashboard: stat tiles and the year-grid activity calendar (§2.4 item 3). Per-type
   * counts per day rather than one total, because decision 6 puts the breakdown in the cell tooltip
   * and a totals-only endpoint would need a second pass to add it.
   *
   * Two halves, and the seam is the point. `rollup_usage_daily_user()` rewrites the last two days
   * every hour, so those two days are still moving; this reads them live from `usage_events`
   * instead, and takes the rollup only for days it will never touch again. The alternative — read
   * the rollup for everything before today — leaves yesterday under-reporting by up to an hour
   * whenever the day rolls over between two runs of the timer.
   *
   * Uncapped on purpose. The rollup is one row per active day, so a year of daily use is 365 rows
   * and "all time" costs the same as "last 30 days" — which is what lets the range control mean
   * all-time rather than a window we picked.
   */
  fastify.get('/usage/activity', async (request, reply) => {
    const tenantId = request.user.tenantId;
    const userId = request.user.id;

    // `to_char` rather than letting pg hand back a `date`: node-pg parses OID 1082 into a JS Date at
    // *local* midnight, so a browser west of UTC would render every cell one day early.
    let result;
    try {
      result = await sql<{
        date: string;
        calls: number;
        emails: number;
        research: number;
      }>`
        SELECT
          to_char(date, 'YYYY-MM-DD') AS date,
          calls_completed AS calls,
          emails_generated AS emails,
          signals_researched AS research
        FROM public.usage_daily_user
        WHERE tenant_id = ${tenantId}::uuid
          AND user_id = ${userId}::uuid
          AND date < current_date - 1
        UNION ALL
        SELECT
          to_char(date_trunc('day', created_at)::date, 'YYYY-MM-DD'),
          COUNT(*) FILTER (WHERE event_type = 'call_completed')::int,
          COUNT(*) FILTER (WHERE event_type = 'email_generated')::int,
          COUNT(*) FILTER (WHERE event_type = 'signal_researched')::int
        FROM public.usage_events
        WHERE tenant_id = ${tenantId}::uuid
          AND user_id = ${userId}::uuid
          AND created_at >= date_trunc('day', now()) - INTERVAL '1 day'
          AND event_type IN ('call_completed', 'email_generated', 'signal_researched')
        GROUP BY 1
        ORDER BY 1 ASC
      `.execute(getDb());
    } catch (error) {
      throw createAppError('DB_ERROR', (error as Error).message, 500);
    }

    // Both halves already exclude every other event type, so a returned day always has activity —
    // the frontend can treat "absent" as "nothing happened" without checking for zero rows.
    const days = result.rows.map((row) => ({
      date: row.date,
      calls: Number(row.calls),
      emails: Number(row.emails),
      research: Number(row.research),
    }));

    return reply.send({ days });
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

    // Folded in Postgres rather than pulled into the gateway. The old 5,000-row
    // cap made a busy window look like a quiet one, and `truncated` is a
    // footnote nobody reads while comparing two numbers.
    let aggregate;
    try {
      aggregate = await aggregateQuality(getDb(), { since, tenantId: query.tenantId });
    } catch (error) {
      throw createAppError('DB_ERROR', (error as Error).message, 500);
    }

    // Seller feedback is the only human judgement in the set; everything else
    // above is the system assessing itself.
    let feedback = summarizeFeedback([]);
    try {
      feedback = await aggregateFeedback(getDb(), { since, tenantId: query.tenantId });
    } catch (feedbackError) {
      // A missing feedback table (migration not yet applied) must not take the
      // whole dashboard down — the pre-production metrics are still useful.
      request.log.warn({ err: feedbackError }, 'generate-quality: feedback query failed');
    }

    return reply.send({
      days,
      rowCount: aggregate.rowCount,
      // Vestigial. It reported the old 5,000-row cap, which folding the aggregate
      // into Postgres removed; it has been constant `false` ever since and the panel
      // no longer branches on it. Kept only so an older client does not see the field
      // disappear — drop it with the next contract change.
      truncated: false,
      summary: aggregate.summary,
      trend: aggregate.trend,
      feedback,
    });
  });

  /**
   * GET /admin/spend — super-admin: what each model actually cost.
   *
   * Reads `usage_events` rather than the `usage_daily` rollup for two reasons: the rollup has no
   * model axis, and it lags up to an hour — which is exactly the hour after a model swap when the
   * question "did that get cheaper?" is being asked.
   *
   * `costUsd` is null for every provider that does not report a price (OpenAI direct, Cartesia),
   * so `pricedEvents` is reported beside it: a low spend on a large event count means "mostly
   * unpriced", not "cheap".
   */
  fastify.get('/admin/spend', { preHandler: [requireRole(ROLES.SUPERADMIN)] }, async (request, reply) => {
    const query = request.query as { days?: string };
    const parsed = parseInt(query.days ?? '30', 10);
    const days = Number.isNaN(parsed) ? 30 : Math.min(90, Math.max(1, parsed));
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    try {
      const rows = await getDb()
        .selectFrom('usage_events')
        .select((eb) => [
          'ai_model',
          'ai_provider',
          eb.fn.sum<string>('cost_usd').as('cost_usd'),
          eb.fn.countAll<string>().as('events'),
          eb.fn.count<string>('cost_usd').as('priced_events'),
        ])
        .where('created_at', '>=', since)
        .groupBy(['ai_model', 'ai_provider'])
        .execute();

      const models = rows
        // numeric and bigint both come back as strings.
        .map((row) => ({
          model: row.ai_model ?? 'unknown',
          provider: row.ai_provider ?? 'unknown',
          costUsd: Number(row.cost_usd ?? 0),
          events: Number(row.events),
          pricedEvents: Number(row.priced_events),
        }))
        .sort((a, b) => b.costUsd - a.costUsd);

      return reply.send({
        days,
        models,
        totalCostUsd: models.reduce((sum, row) => sum + row.costUsd, 0),
      });
    } catch (error) {
      throw createAppError('DB_ERROR', (error as Error).message, 500);
    }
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
