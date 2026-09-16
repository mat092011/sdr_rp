import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { config } from '../../config.js';
import { enforceDemoUserTokenBudget, enforceTokenBudget } from '../../plugins/demo.plugin.js';
import { requireTenantConsistency } from '../../plugins/guards.js';
import { aiApi } from '../../services/ai/ai-api.service.js';
import { getAiPrompts } from '../../services/ai-prompts.service.js';
import { ASSISTANT_TOOLS, toChatCompletionTools } from '../../services/assistant-tools.js';
import { countEventsToday, track } from '../../services/usage.service.js';
import { createAppError } from '../../types/index.js';

const schema = z.object({
  language: z.string().default('en'),
  context: z.object({
    currentPage: z.string().optional(),
    userName: z.string().optional(),
  }).optional(),
});

const chatSchema = z.object({
  language: z.string().default('en'),
  context: z.object({ currentPage: z.string().optional(), userName: z.string().optional() }).optional(),
  messages: z.array(z.object({
    role: z.enum(['user', 'assistant', 'tool']),
    content: z.string(),
    toolCallId: z.string().optional(),
    toolCalls: z.array(z.object({ id: z.string(), name: z.string(), arguments: z.string() })).optional(),
  })).max(40),
});

const webSearchSchema = z.object({
  query: z.string().min(3).max(400),
  focus: z.string().max(200).optional(),
  language: z.string().default('en'),
});

export const DEFAULT_ASSISTANT_SYSTEM = `You are the {{brand}} voice copilot, a universal assistant for a B2B sales platform.

Speak in {{language}}. The user is {{userName}} and is currently on {{currentPage}}.

Keep every reply to one or two short sentences. Always act through the available tools instead of describing steps. Before calling create_campaign or run_research, restate the relevant parameters and get an explicit yes from the user. Call get_context when the user references campaigns ambiguously. Use search_web whenever external or current information is needed, including company facts, people, or news, before answering or filling tool parameters. Never invent facts; search instead. After start_call_simulation is accepted, say one short handoff sentence and stop talking. If a tool returns ok:false, apologize briefly and suggest what to do next.`;

function interpolateAssistantPrompt(template: string, values: Record<string, string>): string {
  return Object.entries(values).reduce(
    (prompt, [key, value]) => prompt.replaceAll(`{{${key}}}`, value),
    template,
  );
}

export async function assistantRoutes(fastify: FastifyInstance) {
  fastify.post('/ai/assistant-session', {
    preHandler: [requireTenantConsistency()],
    config: { rateLimit: { max: 10, timeWindow: '1 minute' } },
  }, async (request, reply) => {
    await enforceTokenBudget(request, reply);
    if (reply.sent) return;
    await enforceDemoUserTokenBudget(request, reply);
    if (reply.sent) return;

    const body = schema.parse(request.body);
    const { tenant, user } = request;
    if (tenant.plan === 'demo') {
      const startsToday = await countEventsToday(tenant.id, ['assistant_session_started']);
      if (startsToday >= 20) {
        throw createAppError('DEMO_LIMIT_EXCEEDED', 'Demo assistant session limit reached. Upgrade to continue.', 403);
      }
    }

    try {
      if (!(await aiApi.isConfigured(tenant.id, 'realtime'))) throw new Error('not configured');
    } catch {
      throw createAppError('REALTIME_UNAVAILABLE', 'Realtime is unavailable for this tenant.', 409);
    }

    const prompts = getAiPrompts();
    const instructions = interpolateAssistantPrompt(prompts.assistant_system ?? DEFAULT_ASSISTANT_SYSTEM, {
      language: body.language,
      currentPage: body.context?.currentPage ?? 'an unknown page',
      userName: body.context?.userName ?? 'the user',
      brand: 'Neurobound',
    });
    const secret = await aiApi.createRealtimeSession(tenant.id, {
      model: config.AI_REALTIME_MODEL,
      instructions,
      voice: config.AI_REALTIME_VOICE,
      language: body.language,
      tools: [...ASSISTANT_TOOLS],
    });

    await track({
      tenantId: tenant.id,
      userId: user.id,
      eventType: 'assistant_session_started',
      feature: 'assistant',
      aiProvider: secret.provider,
      aiModel: secret.model,
      metadata: { mode: 'realtime' },
    });
    return reply.send({ clientSecret: secret.clientSecret, model: secret.model, expiresAt: secret.expiresAt });
  });

  fastify.post('/ai/assistant-chat', {
    preHandler: [requireTenantConsistency()],
    config: { rateLimit: { max: 40, timeWindow: '1 minute' } },
  }, async (request, reply) => {
    await enforceTokenBudget(request, reply);
    if (reply.sent) return;
    await enforceDemoUserTokenBudget(request, reply);
    if (reply.sent) return;

    const body = chatSchema.parse(request.body);
    const { tenant, user } = request;
    const prompts = getAiPrompts();
    const system = interpolateAssistantPrompt(prompts.assistant_system ?? DEFAULT_ASSISTANT_SYSTEM, {
      language: body.language,
      currentPage: body.context?.currentPage ?? 'an unknown page',
      userName: body.context?.userName ?? 'the user',
      brand: 'Neurobound',
    });
    const response = await aiApi.chatCompleteWithTools(tenant.id, [
      { role: 'system', content: system },
      ...body.messages.map((message) => message.role === 'tool'
        ? { role: 'tool' as const, toolCallId: message.toolCallId ?? '', content: message.content }
        : message.role === 'assistant' && message.toolCalls
          ? { role: 'assistant' as const, content: message.content, toolCalls: message.toolCalls }
          : { role: message.role, content: message.content } as { role: 'user' | 'assistant'; content: string }),
    ], toChatCompletionTools());

    await track({
      tenantId: tenant.id,
      userId: user.id,
      eventType: 'assistant_turn',
      feature: 'assistant',
      tokensIn: response.tokensIn,
      tokensOut: response.tokensOut,
      costUsd: response.costUsd,
      aiProvider: response.provider,
      aiModel: response.model,
      metadata: { mode: 'text' },
    });
    return reply.send({ message: response.content, toolCalls: response.toolCalls, model: response.model });
  });

  fastify.post('/ai/assistant-web-search', {
    preHandler: [requireTenantConsistency()],
    config: { rateLimit: { max: 10, timeWindow: '1 minute' } },
  }, async (request, reply) => {
    await enforceTokenBudget(request, reply);
    if (reply.sent) return;
    await enforceDemoUserTokenBudget(request, reply);
    if (reply.sent) return;

    const body = webSearchSchema.parse(request.body);
    const { tenant, user } = request;
    const response = await aiApi.research(
      tenant.id,
      `You are a concise web research helper. Answer in ${body.language}. Return plain text of no more than 200 words with key facts and source names.`,
      `Research this request using the web: ${body.query}${body.focus ? `\nFocus: ${body.focus}` : ''}`,
      { maxTokens: 700 },
    );

    await track({
      tenantId: tenant.id,
      userId: user.id,
      eventType: 'assistant_turn',
      feature: 'assistant',
      tokensIn: response.tokensIn,
      tokensOut: response.tokensOut,
      costUsd: response.costUsd,
      aiProvider: response.provider,
      aiModel: response.model,
      metadata: { mode: 'web_search' },
    });
    return reply.send({ result: response.content, model: response.model });
  });
}
