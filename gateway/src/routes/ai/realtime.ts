import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { config } from '../../config.js';
import { enforceDemoLimit, enforceTokenBudget } from '../../plugins/demo.plugin.js';
import { requireTenantConsistency } from '../../plugins/guards.js';
import { aiApi } from '../../services/ai/ai-api.service.js';
import { buildRealtimeInstructions } from '../../services/train-prompt-builder.js';
import { getTrainPrompts } from '../../services/train-prompts.service.js';
import { countEventsToday, track } from '../../services/usage.service.js';
import { createAppError } from '../../types/index.js';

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
  }),
  language: z.string().default('en'),
  difficulty: z.number().int().min(1).max(3).default(2),
  currentWarmth: z.number().min(0).max(10).default(5),
  history: z.array(messageSchema).optional().default([]),
  campaignContext: campaignContextSchema,
  campaignId: z.string().uuid().optional(),
});

const REPORT_WARMTH_TOOL = {
  type: 'function',
  name: 'report_warmth',
  description: 'Report the earned change in the prospect warmth after each prospect reply.',
  parameters: {
    type: 'object',
    properties: {
      delta: { type: 'integer', minimum: -3, maximum: 3 },
      reason: { type: 'string' },
    },
    required: ['delta'],
    additionalProperties: false,
  },
};

// Realtime currently uses the configured GA voice for every personality. Keeping this
// mapping centralized permits a verified per-personality map to be added without exposing it.
function voiceForPersonality(_personality: z.infer<typeof schema>['persona']['personality']): string {
  return config.AI_REALTIME_VOICE;
}

export async function realtimeRoutes(fastify: FastifyInstance) {
  fastify.post('/ai/realtime-session', {
    preHandler: [requireTenantConsistency()],
    config: { rateLimit: { max: 10, timeWindow: '1 minute' } },
  }, async (request, reply) => {
    await enforceDemoLimit('calls', request, reply);
    if (reply.sent) return;
    await enforceTokenBudget(request, reply);
    if (reply.sent) return;

    const body = schema.parse(request.body);
    const { tenant, user } = request;
    if (tenant.plan === 'demo') {
      const startsToday = await countEventsToday(tenant.id, ['call_started']);
      if (startsToday >= tenant.demoLimits.callsPerDay * 3) {
        throw createAppError('DEMO_LIMIT_EXCEEDED', 'Demo Realtime session limit reached. Upgrade to continue.', 403);
      }
    }

    try {
      if (!(await aiApi.isConfigured(tenant.id, 'realtime'))) throw new Error('not configured');
    } catch {
      throw createAppError('REALTIME_UNAVAILABLE', 'Realtime is unavailable for this tenant.', 409);
    }

    const prompts = await getTrainPrompts(tenant.id);
    const instructions = buildRealtimeInstructions(body, prompts);
    const secret = await aiApi.createRealtimeSession(tenant.id, {
      model: config.AI_REALTIME_MODEL,
      instructions,
      voice: voiceForPersonality(body.persona.personality),
      language: body.language,
      tools: [REPORT_WARMTH_TOOL],
    });

    await track({
      tenantId: tenant.id,
      userId: user.id,
      eventType: 'call_started',
      feature: 'train',
      aiProvider: secret.provider,
      aiModel: secret.model,
      metadata: { callType: body.callType, campaignId: body.campaignId, mode: 'realtime' },
    });
    return reply.send({ clientSecret: secret.clientSecret, model: secret.model, expiresAt: secret.expiresAt });
  });
}
