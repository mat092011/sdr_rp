import type { FastifyInstance } from 'fastify';
import { aiApi } from '../../services/ai/ai-api.service.js';
import { track } from '../../services/usage.service.js';
import { requireTenantConsistency } from '../../plugins/guards.js';

export async function transcribeRoutes(fastify: FastifyInstance) {
  fastify.post('/ai/transcribe', { preHandler: [requireTenantConsistency()], config: { rateLimit: { max: 40, timeWindow: '1 minute' } } }, async (request, reply) => {
    const { tenant, user } = request;

    const data = await request.file();
    if (!data) {
      return reply.status(400).send({
        error: { code: 'NO_FILE', message: 'No audio file provided' },
      });
    }

    const chunks: Buffer[] = [];
    for await (const chunk of data.file) {
      chunks.push(chunk as Buffer);
    }
    const audioBuffer = Buffer.concat(chunks);
    const filename = data.filename || 'audio.webm';

    // Optional language hint (sent before the file in the multipart body) — biases Whisper
    // to the call language so it doesn't hallucinate stock phrases in other languages.
    const langField = data.fields?.language;
    const language =
      langField && !Array.isArray(langField) && langField.type === 'field'
        ? String(langField.value)
        : undefined;

    const t0 = Date.now();
    const result = await aiApi.transcribe(tenant.id, audioBuffer, filename, language);
    const sttMs = Date.now() - t0;
    const durationSeconds = Math.round(audioBuffer.length / 16000); // rough estimate

    await track({
      tenantId: tenant.id,
      userId: user.id,
      eventType: 'transcription',
      feature: 'train',
      aiProvider: result.provider,
      aiModel: result.model,
      // C6: `sttSource` tells the batch path from the C6a streaming one. Without it the STT term is
      // unmeasurable in aggregate — which is why measurements.md §1 has to label its own baseline
      // "fallback path" — and `M7`'s cost delta cannot be answered.
      metadata: { sttSource: 'batch', durationSeconds, sttMs, audioBytes: audioBuffer.length, language },
    });

    return reply.send({ text: result.text });
  });
}
