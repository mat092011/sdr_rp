import type { FastifyInstance } from 'fastify';
import { getDb } from '../../lib/db.js';
import { createAppError } from '../../types/index.js';

type CallType = 'cold_call' | 'discovery' | 'demo' | 'closing' | 'negotiation';

/** Allow-list for the `callType` query parameter — an unrecognised value is ignored, not rejected. */
const ALL_CALL_TYPES: CallType[] = ['cold_call', 'discovery', 'demo', 'closing', 'negotiation'];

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
    const { id: userId, tenantId } = request.user;
    const query = request.query as { page?: string; limit?: string; callType?: string };
    const page = Math.max(1, parseInt(query.page ?? '1', 10));
    const limit = Math.min(parseInt(query.limit ?? '20', 10), 100);
    const offset = (page - 1) * limit;
    // Filtered in SQL, not in the browser (T7). The page used to fetch ten rows and filter the
    // array, so "Discovery" showed however many of the newest ten happened to be discovery calls
    // and the pager still counted every call type — a filter that quietly means something else.
    const callType = ALL_CALL_TYPES.includes(query.callType as CallType)
      ? (query.callType as CallType)
      : null;

    const db = getDb();
    let rows;
    let totalRow;
    try {
      // The `tenant_id` predicates are the isolation rule, not the filter: user ids are unique so
      // this reads the same rows either way, but a query without one is a leak waiting for the day
      // ids stop being the only thing standing between two tenants (CLAUDE.md, "no RLS").
      let listQuery = db
        .selectFrom('call_reports')
        .leftJoin('campaigns', 'campaigns.id', 'call_reports.campaign_id')
        .selectAll('call_reports')
        .select(['campaigns.id as joined_campaign_id', 'campaigns.name as joined_campaign_name'])
        .where('call_reports.tenant_id', '=', tenantId)
        .where('call_reports.user_id', '=', userId);

      let countQuery = db
        .selectFrom('call_reports')
        .select((eb) => eb.fn.countAll().as('count'))
        .where('tenant_id', '=', tenantId)
        .where('user_id', '=', userId);

      if (callType) {
        listQuery = listQuery.where('call_reports.call_type', '=', callType);
        countQuery = countQuery.where('call_type', '=', callType);
      }

      [rows, totalRow] = await Promise.all([
        listQuery.orderBy('call_reports.created_at', 'desc').limit(limit).offset(offset).execute(),
        countQuery.executeTakeFirstOrThrow(),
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
    const { id: userId, tenantId } = request.user;

    const row = await getDb()
      .selectFrom('call_reports')
      .leftJoin('campaigns', 'campaigns.id', 'call_reports.campaign_id')
      .selectAll('call_reports')
      .select(['campaigns.id as joined_campaign_id', 'campaigns.name as joined_campaign_name'])
      .where('call_reports.id', '=', id)
      .where('call_reports.tenant_id', '=', tenantId)
      .where('call_reports.user_id', '=', userId)
      .executeTakeFirst()
      .catch(() => undefined);

    if (!row) throw createAppError('NOT_FOUND', 'Report not found', 404);

    return reply.send(toCallReport(withCampaign(row as unknown as JoinedReportRow)));
  });
}
