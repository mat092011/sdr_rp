import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { chatComplete } from '../../services/ai.service.js';
import { track } from '../../services/usage.service.js';
import { enforceDemoLimit, enforceTokenBudget } from '../../plugins/demo.plugin.js';
import { requireTenantConsistency } from '../../plugins/guards.js';
import type { SequenceEmail, TenantContext } from '../../types/index.js';
import { getAiPrompts } from '../../services/ai-prompts.service.js';
import { interpolate } from '../../services/train-prompts.service.js';

const schema = z.object({
  prospectName: z.string().min(1),
  prospectTitle: z.string().min(1),
  prospectCompany: z.string().min(1),
  signal: z.string().optional(),
  socialProof: z.string().optional(),
  senderName: z.string().optional(),
  senderTitle: z.string().optional(),
});

function buildTenantContext(tenant: TenantContext): string {
  if (tenant.about && tenant.about.trim()) {
    return `COMPANY CONTEXT:
${tenant.about.trim()}`;
  }
  return `COMPANY CONTEXT: Not yet configured by admin.
Write emails that are structurally correct but note that personalisation
will improve significantly once the admin configures their company context.`;
}

function buildProspectContext(body: z.infer<typeof schema>): string {
  return `PROSPECT:
Name: ${body.prospectName}
Title: ${body.prospectTitle}
Company: ${body.prospectCompany}

SIGNAL / OUTREACH TRIGGER:
${body.signal ?? 'None provided — infer the most likely problem from title and company.'}

SOCIAL PROOF AVAILABLE:
${body.socialProof ?? 'None — do not invent proof. Use interest-based CTAs only.'}

SENDER:
${body.senderName ? `${body.senderName}${body.senderTitle ? `, ${body.senderTitle}` : ''}` : 'Not provided'}`.trim();
}

export async function sequencesRoutes(fastify: FastifyInstance) {
  fastify.post('/ai/sequences', { preHandler: [requireTenantConsistency()], config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (request, reply) => {
    await enforceDemoLimit('emails', request, reply);
    if (reply.sent) return;
    await enforceTokenBudget(request, reply);
    if (reply.sent) return;

    const body = schema.parse(request.body);
    const { tenant, user } = request;

    const prompts = await getAiPrompts();
    const systemPrompt = interpolate(prompts.sequences_system ?? '', {
      tenantContext: buildTenantContext(tenant),
    });
    const userPrompt = interpolate(prompts.sequences_user_template ?? '', {
      context: buildProspectContext(body),
    });

    const t0 = Date.now();
    const aiResponse = await chatComplete(
      tenant.id,
      tenant.aiProvider,
      [
        { role: 'system' as const, content: systemPrompt },
        { role: 'user' as const, content: userPrompt },
      ],
      { maxTokens: 4096 },
    );
    const aiMs = Date.now() - t0;

    let parsed: { sequence?: unknown };
    try {
      parsed = JSON.parse(aiResponse.content) as { sequence?: unknown };
    } catch {
      return reply.status(500).send({
        error: 'Failed to parse sequence output. Please try again.',
      });
    }

    if (
      !parsed?.sequence ||
      !Array.isArray(parsed.sequence) ||
      parsed.sequence.length !== 5
    ) {
      return reply.status(500).send({
        error: 'Incomplete sequence returned. Please try again.',
      });
    }

    const sequence = parsed.sequence as SequenceEmail[];

    await track({
      tenantId: tenant.id,
      userId: user.id,
      eventType: 'sequence_generated',
      feature: 'sequences',
      tokensIn: aiResponse.tokensIn,
      tokensOut: aiResponse.tokensOut,
      aiProvider: tenant.aiProvider,
      aiModel: aiResponse.model,
      metadata: {
        prospectCompany: body.prospectCompany,
        hasSignal: !!body.signal,
        hasSocialProof: !!body.socialProof,
        emailCount: 5,
        aiMs,
      },
    });

    return reply.send({
      sequence,
      model: aiResponse.model,
    });
  });
}
