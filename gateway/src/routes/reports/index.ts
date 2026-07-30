import type { FastifyInstance } from 'fastify';
import { getDb } from '../../lib/db.js';
import { createAppError } from '../../types/index.js';

interface DbCallReport {
  id: string;
  tenant_id: string;
  user_id: string;
  campaign_id: string | null;
  call_type: string;
  language: string;
  transcript: unknown;
  // pg gives numeric as string and timestamptz as Date; both are normalised in toCallReport.
  warmth_final: number | string;
  grade: string | null;
  report: unknown;
  created_at: Date | string;
  campaign?: { id: string; name: string } | null;
}

function toCallReport(r: DbCallReport) {
  return {
    id: r.id,
    tenantId: r.tenant_id,
    userId: r.user_id,
    campaignId: r.campaign_id,
    campaign: r.campaign ?? null,
    callType: r.call_type,
    language: r.language,
    transcript: r.transcript,
    // warmth_final is numeric — pg returns it as a string.
    warmthFinal: Number(r.warmth_final),
    grade: r.grade,
    report: r.report,
    createdAt:
      r.created_at instanceof Date ? r.created_at.toISOString() : (r.created_at as string),
  };
}

// Shared shape for the two report queries: the campaign relation is a left join
// mapped back into `campaign: { id, name } | null` (previously a PostgREST embed).
type JoinedReportRow = Omit<DbCallReport, 'campaign'> & {
  joined_campaign_id: string | null;
  joined_campaign_name: string | null;
};

function withCampaign(row: JoinedReportRow): DbCallReport {
  const { joined_campaign_id, joined_campaign_name, ...rest } = row;
  return {
    ...rest,
    campaign: joined_campaign_id
      ? { id: joined_campaign_id, name: joined_campaign_name as string }
      : null,
  };
}

export async function reportsRoutes(fastify: FastifyInstance) {
  // GET /reports — user's own call reports, newest first
  fastify.get('/reports', async (request, reply) => {
    const { id: userId } = request.user;
    const query = request.query as { page?: string; limit?: string };
    const page = Math.max(1, parseInt(query.page ?? '1', 10));
    const limit = Math.min(parseInt(query.limit ?? '20', 10), 100);
    const offset = (page - 1) * limit;

    const db = getDb();
    let rows;
    let totalRow;
    try {
      [rows, totalRow] = await Promise.all([
        db
          .selectFrom('call_reports')
          .leftJoin('campaigns', 'campaigns.id', 'call_reports.campaign_id')
          .selectAll('call_reports')
          .select(['campaigns.id as joined_campaign_id', 'campaigns.name as joined_campaign_name'])
          .where('call_reports.user_id', '=', userId)
          .orderBy('call_reports.created_at', 'desc')
          .limit(limit)
          .offset(offset)
          .execute(),
        db
          .selectFrom('call_reports')
          .select((eb) => eb.fn.countAll().as('count'))
          .where('user_id', '=', userId)
          .executeTakeFirstOrThrow(),
      ]);
    } catch (error) {
      throw createAppError('DB_ERROR', (error as Error).message, 500);
    }

    const data = (rows as unknown as JoinedReportRow[]).map((r) => toCallReport(withCampaign(r)));
    return reply.send({ data, total: Number(totalRow.count), page, limit });
  });

  // GET /reports/:id — single call report
  fastify.get('/reports/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const { id: userId } = request.user;

    const row = await getDb()
      .selectFrom('call_reports')
      .leftJoin('campaigns', 'campaigns.id', 'call_reports.campaign_id')
      .selectAll('call_reports')
      .select(['campaigns.id as joined_campaign_id', 'campaigns.name as joined_campaign_name'])
      .where('call_reports.id', '=', id)
      .where('call_reports.user_id', '=', userId)
      .executeTakeFirst()
      .catch(() => undefined);

    if (!row) throw createAppError('NOT_FOUND', 'Report not found', 404);

    return reply.send(toCallReport(withCampaign(row as unknown as JoinedReportRow)));
  });
}
