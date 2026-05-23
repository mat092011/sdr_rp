import type { FastifyInstance } from 'fastify';
import { supabaseAdmin } from '../../lib/supabase.js';
import { createAppError } from '../../types/index.js';

interface DbCallReport {
  id: string;
  tenant_id: string;
  user_id: string;
  campaign_id: string | null;
  call_type: string;
  language: string;
  transcript: unknown;
  warmth_final: number;
  grade: string | null;
  report: unknown;
  created_at: string;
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
    warmthFinal: r.warmth_final,
    grade: r.grade,
    report: r.report,
    createdAt: r.created_at,
  };
}

// Supabase nested select returns the joined relation under the FK-target name.
// `campaign:campaigns(id,name)` aliases the row shape so it matches our type.
const SELECT_WITH_CAMPAIGN = '*, campaign:campaigns(id, name)';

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
      .select(SELECT_WITH_CAMPAIGN, { count: 'exact' })
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) throw createAppError('DB_ERROR', error.message, 500);

    return reply.send({ data: ((data ?? []) as unknown as DbCallReport[]).map(toCallReport), total: count ?? 0, page, limit });
  });

  // GET /reports/:id — single call report
  fastify.get('/reports/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const { id: userId } = request.user;

    const { data, error } = await supabaseAdmin
      .from('call_reports')
      .select(SELECT_WITH_CAMPAIGN)
      .eq('id', id)
      .eq('user_id', userId)
      .single();

    if (error || !data) throw createAppError('NOT_FOUND', 'Report not found', 404);

    return reply.send(toCallReport(data as unknown as DbCallReport));
  });
}
