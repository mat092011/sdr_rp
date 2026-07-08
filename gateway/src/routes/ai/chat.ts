import { PassThrough } from 'node:stream';
import type { FastifyInstance } from 'fastify';
import { chatComplete, chatCompleteStream } from '../../services/ai.service.js';
import { track } from '../../services/usage.service.js';
import { enforceTokenBudget } from '../../plugins/demo.plugin.js';
import { requireTenantConsistency } from '../../plugins/guards.js';
import { getTrainPrompts } from '../../services/train-prompts.service.js';
import { config } from '../../config.js';
import { buildChatPromptParts, chatRequestSchema, parseWarmth } from './chat.shared.js';

export async function chatRoutes(fastify: FastifyInstance) {
  fastify.post('/ai/chat', { preHandler: [requireTenantConsistency()], config: { rateLimit: { max: 40, timeWindow: '1 minute' } } }, async (request, reply) => {
    await enforceTokenBudget(request, reply);
    if (reply.sent) return;

    const body = chatRequestSchema.parse(request.body);
    const { tenant, user } = request;

    const prompts = await getTrainPrompts(tenant.id);
    const messages = buildChatPromptParts(body, prompts, tenant.aiProvider);

    const t0 = Date.now();
    const aiResponse = await chatComplete(tenant.id, tenant.aiProvider, messages, {
      temperature: 0.8,
      maxTokens: 300,
      // Env override is an OpenAI model id; other providers keep their per-provider default.
      model: tenant.aiProvider === 'openai' ? config.TRAIN_CHAT_MODEL : undefined,
    });
    const llmTotalMs = Date.now() - t0;

    const warmth = parseWarmth(aiResponse.content);

    await track({
      tenantId: tenant.id,
      userId: user.id,
      eventType: 'call_turn',
      feature: 'train',
      tokensIn: aiResponse.tokensIn,
      tokensOut: aiResponse.tokensOut,
      aiProvider: tenant.aiProvider,
      aiModel: aiResponse.model,
      metadata: { turnIndex: body.turnIndex, callType: body.callType, campaignId: body.campaignId, llmTotalMs, warmthParsed: warmth.parsed },
    });

    return reply.send({ prospectResponse: warmth.visibleText, warmthDelta: warmth.delta, model: aiResponse.model });
  });

  fastify.post('/ai/chat/stream', { preHandler: [requireTenantConsistency()], config: { rateLimit: { max: 40, timeWindow: '1 minute' } } }, async (request, reply) => {
    await enforceTokenBudget(request, reply);
    if (reply.sent) return;

    const body = chatRequestSchema.parse(request.body);
    const { tenant, user } = request;

    const prompts = await getTrainPrompts(tenant.id);
    const messages = buildChatPromptParts(body, prompts, tenant.aiProvider);

    const sseStream = new PassThrough();

    reply.header('Content-Type', 'text/event-stream');
    reply.header('Cache-Control', 'no-cache');
    reply.header('Connection', 'keep-alive');
    reply.header('X-Accel-Buffering', 'no');
    void reply.send(sseStream);

    let fullContent = '';
    let tokensIn = 0;
    let tokensOut = 0;
    let model = '';
    let clientGone = false;
    let warmthParsed = false;
    request.raw.on('close', () => { clientGone = true; });

    const t0 = Date.now();
    let llmTtfbMs: number | undefined;

    try {
      for await (const event of chatCompleteStream(tenant.id, tenant.aiProvider, messages, {
        temperature: 0.8,
        maxTokens: 300,
        // Env override is an OpenAI model id; other providers keep their per-provider default.
      model: tenant.aiProvider === 'openai' ? config.TRAIN_CHAT_MODEL : undefined,
      })) {
        if (clientGone) break;
        if (event.type === 'token') {
          if (llmTtfbMs === undefined) llmTtfbMs = Date.now() - t0;
          fullContent += event.text;
          sseStream.write(`event: token\ndata: ${JSON.stringify({ text: event.text })}\n\n`);
        } else if (event.type === 'done') {
          tokensIn = event.tokensIn;
          tokensOut = event.tokensOut;
          model = event.model;
        }
      }

      if (!clientGone) {
        const warmth = parseWarmth(fullContent);
        warmthParsed = warmth.parsed;
        sseStream.write(`event: done\ndata: ${JSON.stringify({ warmthDelta: warmth.delta, prospectResponse: warmth.visibleText, model, tokensIn, tokensOut })}\n\n`);
      }

      const llmTotalMs = Date.now() - t0;
      await track({
        tenantId: tenant.id,
        userId: user.id,
        eventType: 'call_turn',
        feature: 'train',
        tokensIn,
        tokensOut,
        aiProvider: tenant.aiProvider,
        aiModel: model,
        metadata: { turnIndex: body.turnIndex, callType: body.callType, campaignId: body.campaignId, llmTtfbMs, llmTotalMs, warmthParsed },
      });
    } catch (err) {
      if (!clientGone) {
        sseStream.write(`event: error\ndata: ${JSON.stringify({ message: (err as Error).message })}\n\n`);
      }
    } finally {
      sseStream.end();
    }
  });
}
