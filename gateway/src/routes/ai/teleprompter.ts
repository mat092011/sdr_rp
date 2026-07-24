import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { requireTenantConsistency } from '../../plugins/guards.js';
import { createAppError } from '../../types/index.js';
import { aiApi } from '../../services/ai/ai-api.service.js';
import { track } from '../../services/usage.service.js';
import {
  createTeleprompterSession,
  getTeleprompterSession,
  appendSegmentAndCues,
  endTeleprompterSession,
  loadCueContext,
} from '../../services/teleprompter.service.js';
import { generateCues } from '../../services/cue-engine.service.js';
import { availableTransports } from '../../services/dialer-transport.service.js';
import type { Cue, TeleprompterSession, TranscriptSegment, TranscriptSpeaker } from '../../types/index.js';

// Persist one segment and, for BUYER turns, the cues it triggers. Shared by the
// text-segment and audio-segment endpoints.
async function ingestSegment(
  tenantId: string,
  session: TeleprompterSession,
  speaker: TranscriptSpeaker,
  text: string,
): Promise<{ cues: Cue[]; session: TeleprompterSession }> {
  const now = new Date().toISOString();
  const segment: TranscriptSegment = { speaker, text, at: now };
  let cues: Cue[] = [];
  if (speaker === 'prospect') {
    const context = await loadCueContext(session);
    cues = await generateCues(tenantId, context, [...session.transcript, segment], now);
  }
  const updated = await appendSegmentAndCues(session, segment, cues);
  return { cues, session: updated };
}

async function requireSession(request: FastifyRequest, id: string): Promise<TeleprompterSession> {
  const session = await getTeleprompterSession(id, request.tenant.id, request.user.id);
  if (!session) throw createAppError('NOT_FOUND', 'Teleprompter session not found', 404);
  return session;
}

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
  // Which capture transports this deployment offers (browser always; dialer when configured).
  fastify.get('/ai/teleprompter/transports', { preHandler: [requireTenantConsistency()] }, async (_request, reply) => {
    return reply.send({ transports: availableTransports() });
  });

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
    const session = await requireSession(request, id);
    if (session.status === 'ended') throw createAppError('SESSION_ENDED', 'Session has ended', 409);
    const out = await ingestSegment(request.tenant.id, session, body.speaker, body.text);
    return reply.send(out);
  });

  // Browser transport: an audio chunk (multipart) is transcribed then ingested
  // as a segment. `speaker` defaults to the seller; the browser sends the
  // prospect's chunks with speaker=prospect to trigger cues.
  fastify.post('/ai/teleprompter/sessions/:id/audio', { preHandler: [requireTenantConsistency()], config: { rateLimit: { max: 120, timeWindow: '1 minute' } } }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const session = await requireSession(request, id);
    if (session.status === 'ended') throw createAppError('SESSION_ENDED', 'Session has ended', 409);

    const data = await request.file();
    if (!data) throw createAppError('NO_FILE', 'No audio chunk provided', 400);

    const chunks: Buffer[] = [];
    for await (const chunk of data.file) chunks.push(chunk as Buffer);
    const audioBuffer = Buffer.concat(chunks);

    const speakerField = data.fields?.speaker;
    const speaker: TranscriptSpeaker =
      speakerField && !Array.isArray(speakerField) && speakerField.type === 'field' && String(speakerField.value) === 'prospect'
        ? 'prospect'
        : 'rep';
    const langField = data.fields?.language;
    const language =
      langField && !Array.isArray(langField) && langField.type === 'field' ? String(langField.value) : undefined;

    const result = await aiApi.transcribe(request.tenant.id, audioBuffer, data.filename || 'chunk.webm', language);
    await track({
      tenantId: request.tenant.id,
      userId: request.user.id,
      eventType: 'transcription',
      feature: 'train',
      aiProvider: result.provider,
      aiModel: result.model,
      metadata: { audioBytes: audioBuffer.length },
    });

    const text = result.text.trim();
    if (!text) return reply.send({ text: '', cues: [], session }); // silence / no speech
    const out = await ingestSegment(request.tenant.id, session, speaker, text);
    return reply.send({ text, ...out });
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
