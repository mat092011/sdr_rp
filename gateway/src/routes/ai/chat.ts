import { PassThrough } from 'node:stream';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { aiApi, trainTextProvider } from '../../services/ai/ai-api.service.js';
import { trainCredentialSlot } from '../../services/ai/credentials.js';
import { track } from '../../services/usage.service.js';
import { enforceDemoUserTokenBudget, enforceTokenBudget } from '../../plugins/demo.plugin.js';
import { requireTenantConsistency } from '../../plugins/guards.js';
import { getTrainPrompts } from '../../services/train-prompts.service.js';
import { callArmsMetadata } from '../../services/train/experiment-arms.service.js';
import { config } from '../../config.js';
import { buildChatPromptParts } from '../../services/train-prompt-builder.js';
import type { AiUsage } from '../../services/ai/contracts.js';
import { AiProviderError } from '../../services/ai/contracts.js';
import { AI_RETRY_AFTER_SECONDS } from '../../lib/constants.js';
import { generateWithRetry, isProviderTimeout, streamWithRetry } from './chat-resilience.js';

const messageSchema = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.string(),
});

const campaignContextSchema = z.object({
  productName: z.string().nullable().optional(),
  productDescription: z.string().nullable().optional(),
  painPoints: z.array(z.string()).optional(),
  icp: z.object({
    industries: z.array(z.string()).optional(),
    companySizes: z.array(z.string()).optional(),
    titles: z.array(z.string()).optional(),
    geographies: z.array(z.string()).optional(),
  }).optional(),
  userNotes: z.string().nullable().optional(),
}).optional();

const schema = z.object({
  callType: z.enum(['cold_call', 'discovery', 'demo', 'closing', 'negotiation']),
  persona: z.object({
    name: z.string(),
    title: z.string(),
    company: z.string(),
    personality: z.enum(['skeptical', 'friendly', 'busy', 'analytical', 'champion']).optional(),
    // Drives the TTS voice (marin/cedar or Cartesia HD) and lets the LLM keep pronouns consistent.
    gender: z.enum(['female', 'male']).optional(),
  }),
  language: z.string().default('en'),
  difficulty: z.number().int().min(1).max(3).default(2),
  currentWarmth: z.number().min(0).max(10).default(5),
  history: z.array(messageSchema),
  userMessage: z.string().min(1),
  turnIndex: z.number().int().min(0),
  campaignContext: campaignContextSchema,
  campaignId: z.string().uuid().optional(),
  // E15 — the call this turn belongs to, so its usage row carries the call's A/B arms. Resolved
  // server-side against the tenant and user; the client never sends an arm.
  callSessionId: z.string().uuid().optional(),
});

type TokenDetails = Pick<AiUsage, 'cachedTokensIn' | 'reasoningTokens'>;

/**
 * M2: forward the provider's cached-prompt and reasoning token counts onto the `call_turn` row —
 * but only the ones it actually reported. An absent key reads as "not reported" and a 0 reads as
 * "reported zero"; the measurement that gates `C7` and `B8` turns on that difference, so a plain
 * spread of undefined values would erase the answer.
 */
function usageDetails(usage: TokenDetails) {
  return {
    ...(usage.cachedTokensIn !== undefined ? { cachedTokensIn: usage.cachedTokensIn } : {}),
    ...(usage.reasoningTokens !== undefined ? { reasoningTokens: usage.reasoningTokens } : {}),
  };
}

/**
 * E13: which credential slot served this turn — `train` (its own key) or `shared` (inherited from the
 * text credential). `usage_events.ai_provider` cannot answer this: it stores the *adapter* id, which
 * reads `openai-compatible` whether the endpoint is OpenAI or OpenRouter, which is exactly why a
 * live re-engining of Train went unnoticed for a day.
 */
function credentialSlot(tenantId: string) {
  const slot = trainCredentialSlot(tenantId);
  return slot ? { credentialSlot: slot } : {};
}

export async function chatRoutes(fastify: FastifyInstance) {
  fastify.post('/ai/chat', { preHandler: [requireTenantConsistency()], config: { rateLimit: { max: 40, timeWindow: '1 minute' } } }, async (request, reply) => {
    await enforceTokenBudget(request, reply);
    if (reply.sent) return;
    await enforceDemoUserTokenBudget(request, reply);
    if (reply.sent) return;

    const body = schema.parse(request.body);
    const { tenant, user } = request;
    // E15 — started now and awaited only at `track`, so the lookup never sits in front of the model.
    const callArms = callArmsMetadata(tenant.id, user.id, body.callSessionId);

    const prompts = getTrainPrompts();
    const messages = buildChatPromptParts(body, prompts);

    // E13: Train resolves its own credential slot, not the shared text provider.
    const provider = trainTextProvider();
    let retryCount = 0;
    const t0 = Date.now();
    let aiResponse;
    try {
      aiResponse = await generateWithRetry(
        () =>
          aiApi.generateTextWithProvider(tenant.id, provider, messages, {
            temperature: 0.8,
            maxTokens: 300,
            model: config.AI_TRAIN_MODEL,
            // C7: the only call site that sets this. Reasoning on a Train turn is dead air —
            // it cannot be spoken, streamed or shown, and it was measured at 62–74 % of every
            // completion (measurements.md §7.5).
            reasoningEffort: config.AI_TRAIN_REASONING_EFFORT,
            timeoutMs: config.AI_CHAT_TOTAL_BUDGET_MS,
            maxRetries: 0,
          }),
        {
          log: request.log,
          provider,
          budgetMs: config.AI_CHAT_TOTAL_BUDGET_MS,
          onRetry: () => { retryCount += 1; },
        },
      );
    } catch (error) {
      await track({
        tenantId: tenant.id,
        userId: user.id,
        eventType: 'call_turn',
        feature: 'train',
        tokensIn: 0,
        tokensOut: 0,
        aiProvider: provider,
        aiModel: config.AI_TRAIN_MODEL,
        metadata: { turnIndex: body.turnIndex, callType: body.callType, campaignId: body.campaignId, language: body.language, llmTotalMs: Date.now() - t0, retryCount, turnFailed: true, ...(await callArms) },
      });
      throw error;
    }
    const llmTotalMs = Date.now() - t0;

    const warmthMatch = aiResponse.content.match(/WARMTH_DELTA:\s*([+-]?\d+(?:\.\d+)?)/);
    const rawDelta = warmthMatch ? parseFloat(warmthMatch[1] ?? '0') : 0;
    const warmthDelta = Math.max(-3, Math.min(3, rawDelta));
    const prospectResponse = aiResponse.content.replace(/\s*WARMTH_DELTA:.*$/m, '').trim();

    await track({
      tenantId: tenant.id,
      userId: user.id,
      eventType: 'call_turn',
      feature: 'train',
      tokensIn: aiResponse.tokensIn,
      tokensOut: aiResponse.tokensOut,
      costUsd: aiResponse.costUsd,
      aiProvider: aiResponse.provider,
      aiModel: aiResponse.model,
      metadata: {
        turnIndex: body.turnIndex, callType: body.callType, campaignId: body.campaignId, language: body.language,
        llmTotalMs, warmthParsed: warmthMatch !== null, retryCount,
        ...usageDetails(aiResponse),
        ...credentialSlot(tenant.id),
        ...(await callArms),
      },
    });

    return reply.send({ prospectResponse, warmthDelta, model: aiResponse.model });
  });

  fastify.post('/ai/chat/stream', { preHandler: [requireTenantConsistency()], config: { rateLimit: { max: 40, timeWindow: '1 minute' } } }, async (request, reply) => {
    await enforceTokenBudget(request, reply);
    if (reply.sent) return;
    await enforceDemoUserTokenBudget(request, reply);
    if (reply.sent) return;

    const body = schema.parse(request.body);
    const { tenant, user } = request;
    // E15 — started now and awaited only at `track`, so the lookup never sits in front of the model.
    const callArms = callArmsMetadata(tenant.id, user.id, body.callSessionId);

    const prompts = getTrainPrompts();
    const messages = buildChatPromptParts(body, prompts);

    const sseStream = new PassThrough();

    reply.header('Content-Type', 'text/event-stream');
    reply.header('Cache-Control', 'no-cache');
    reply.header('Connection', 'keep-alive');
    reply.header('X-Accel-Buffering', 'no');
    void reply.send(sseStream);

    let fullContent = '';
    let tokensIn = 0;
    let tokensOut = 0;
    let costUsd: number | undefined;
    let tokenDetails: TokenDetails = {};
    let model = '';
    // E13: Train resolves its own credential slot. Reassigned from the stream's `done` event, which
    // reports the adapter that actually answered.
    let provider = trainTextProvider();
    let clientGone = false;
    let warmthParsed = false;
    let retryCount = 0;
    request.raw.on('close', () => { clientGone = true; });

    const t0 = Date.now();
    let llmTtfbMs: number | undefined;

    try {
      for await (const event of streamWithRetry(
        () =>
          aiApi.streamTextWithProvider(tenant.id, provider, messages, {
            temperature: 0.8,
            maxTokens: 300,
            model: config.AI_TRAIN_MODEL,
            // C7: the only call site that sets this. Reasoning on a Train turn is dead air —
            // it cannot be spoken, streamed or shown, and it was measured at 62–74 % of every
            // completion (measurements.md §7.5).
            reasoningEffort: config.AI_TRAIN_REASONING_EFFORT,
            timeoutMs: config.AI_CHAT_TOTAL_BUDGET_MS,
            maxRetries: 0,
          }),
        {
          log: request.log,
          provider,
          ttfbBudgetMs: config.AI_CHAT_TTFB_BUDGET_MS,
          shouldAbort: () => clientGone,
          onRetry: () => { retryCount += 1; },
        },
      )) {
        if (clientGone) break;
        if (event.type === 'token') {
          if (llmTtfbMs === undefined) llmTtfbMs = Date.now() - t0;
          fullContent += event.text;
          sseStream.write(`event: token\ndata: ${JSON.stringify({ text: event.text })}\n\n`);
        } else if (event.type === 'done') {
          tokensIn = event.tokensIn;
          tokensOut = event.tokensOut;
          costUsd = event.costUsd;
          tokenDetails = { cachedTokensIn: event.cachedTokensIn, reasoningTokens: event.reasoningTokens };
          model = event.model;
          provider = event.provider;
        }
      }

      if (!clientGone) {
        const warmthMatch = fullContent.match(/WARMTH_DELTA:\s*([+-]?\d+(?:\.\d+)?)/);
        warmthParsed = warmthMatch !== null;
        const rawDelta = warmthMatch ? parseFloat(warmthMatch[1] ?? '0') : 0;
        const warmthDelta = Math.max(-3, Math.min(3, rawDelta));
        const prospectResponse = fullContent.replace(/\s*WARMTH_DELTA:.*$/m, '').trim();
        sseStream.write(`event: done\ndata: ${JSON.stringify({ warmthDelta, prospectResponse, model, tokensIn, tokensOut })}\n\n`);
      }

      const llmTotalMs = Date.now() - t0;
      await track({
        tenantId: tenant.id,
        userId: user.id,
        eventType: 'call_turn',
        feature: 'train',
        tokensIn,
        tokensOut,
        costUsd,
        aiProvider: provider,
        aiModel: model,
        metadata: {
          turnIndex: body.turnIndex, callType: body.callType, campaignId: body.campaignId, language: body.language,
          llmTtfbMs, llmTotalMs, warmthParsed, retryCount,
          ...usageDetails(tokenDetails),
          ...credentialSlot(tenant.id),
          ...(await callArms),
        },
      });
    } catch (err) {
      if (!clientGone) {
        // Additive typed payload — the SSE event names (token|done|error) are the contract.
        const code =
          err instanceof AiProviderError
            ? isProviderTimeout(err) ? 'AI_PROVIDER_TIMEOUT' : err.code
            : 'INTERNAL_ERROR';
        const transient = code !== 'AI_PROVIDER_AUTH_FAILED';
        sseStream.write(`event: error\ndata: ${JSON.stringify({ code, message: (err as Error).message, ...(transient ? { retryAfter: AI_RETRY_AFTER_SECONDS } : {}) })}\n\n`);
      }
      await track({
        tenantId: tenant.id,
        userId: user.id,
        eventType: 'call_turn',
        feature: 'train',
        tokensIn,
        tokensOut,
        costUsd,
        aiProvider: provider,
        aiModel: model || config.AI_TRAIN_MODEL,
        metadata: {
          turnIndex: body.turnIndex, callType: body.callType, campaignId: body.campaignId, language: body.language,
          llmTtfbMs, llmTotalMs: Date.now() - t0, warmthParsed, retryCount, turnFailed: true,
          ...usageDetails(tokenDetails),
          ...credentialSlot(tenant.id),
          ...(await callArms),
        },
      });
    } finally {
      sseStream.end();
    }
  });
}
