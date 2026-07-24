import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { requireTenantConsistency } from '../../plugins/guards.js';
import { createAppError } from '../../types/index.js';
import {
  createTeleprompterSession,
  getTeleprompterSession,
  appendSegmentAndCues,
  endTeleprompterSession,
  loadCueContext,
} from '../../services/teleprompter.service.js';
import { generateCues } from '../../services/cue-engine.service.js';
import type { TranscriptSegment } from '../../types/index.js';

const createSchema = z.object({
  agentId: z.string().uuid().optional(),
  leadId: z.string().uuid().optional(),
  researchRunId: z.string().uuid().optional(),
  source: z.enum(['browser', 'dialer']).optional(),
});

const segmentSchema = z.object({
  speaker: z.enum(['rep', 'prospect']),
  text: z.string().min(1).max(4000),
});

export async function teleprompterRoutes(fastify: FastifyInstance) {
  // Start a live-call session.
  fastify.post('/ai/teleprompter/sessions', { preHandler: [requireTenantConsistency()] }, async (request, reply) => {
    const body = createSchema.parse(request.body);
    const session = await createTeleprompterSession({
      tenantId: request.tenant.id,
      userId: request.user.id,
      agentId: body.agentId ?? null,
      leadId: body.leadId ?? null,
      researchRunId: body.researchRunId ?? null,
      source: body.source,
    });
    return reply.status(201).send(session);
  });

  // Ingest one transcript segment; returns any cues generated from it. Cues are
  // generated off the BUYER's turns (the seller doesn't need cueing on their own
  // words); the segment is always persisted.
  fastify.post('/ai/teleprompter/sessions/:id/segment', { preHandler: [requireTenantConsistency()] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = segmentSchema.parse(request.body);
    const session = await getTeleprompterSession(id, request.tenant.id, request.user.id);
    if (!session) throw createAppError('NOT_FOUND', 'Teleprompter session not found', 404);
    if (session.status === 'ended') throw createAppError('SESSION_ENDED', 'Session has ended', 409);

    const now = new Date().toISOString();
    const segment: TranscriptSegment = { speaker: body.speaker, text: body.text, at: now };

    let cues: Awaited<ReturnType<typeof generateCues>> = [];
    if (body.speaker === 'prospect') {
      const context = await loadCueContext(session);
      cues = await generateCues(request.tenant.id, context, [...session.transcript, segment], now);
    }

    const updated = await appendSegmentAndCues(session, segment, cues);
    return reply.send({ cues, session: updated });
  });

  // End the session.
  fastify.post('/ai/teleprompter/sessions/:id/end', { preHandler: [requireTenantConsistency()] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const session = await getTeleprompterSession(id, request.tenant.id, request.user.id);
    if (!session) throw createAppError('NOT_FOUND', 'Teleprompter session not found', 404);
    await endTeleprompterSession(id, request.tenant.id, request.user.id);
    return reply.send({ ok: true });
  });

  // Fetch a session (transcript + cues) — resume / post-call review.
  fastify.get('/ai/teleprompter/sessions/:id', { preHandler: [requireTenantConsistency()] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const session = await getTeleprompterSession(id, request.tenant.id, request.user.id);
    if (!session) throw createAppError('NOT_FOUND', 'Teleprompter session not found', 404);
    return reply.send(session);
  });
}
