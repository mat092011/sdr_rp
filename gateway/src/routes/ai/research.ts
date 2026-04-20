import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { chatComplete } from '../../services/ai.service.js';
import { track } from '../../services/usage.service.js';
import { enforceDemoLimit } from '../../plugins/demo.plugin.js';
import { requireTenantConsistency } from '../../plugins/guards.js';

const schema = z.object({
  company: z.string().min(1),
  prospectName: z.string().optional(),
  prospectUrl: z.string().url().optional(),
});

export async function researchRoutes(fastify: FastifyInstance) {
  fastify.post('/ai/research', { preHandler: [requireTenantConsistency()] }, async (request, reply) => {
    await enforceDemoLimit('researches', request, reply);
    if (reply.sent) return;

    const body = schema.parse(request.body);
    const { tenant, user } = request;

    const systemPrompt = `You are a B2B sales intelligence analyst. When given a company name or prospect, you identify sales signals and score them. Return structured JSON only.`;

    const userPrompt = `
Research this prospect for B2B outreach:
Company: ${body.company}
${body.prospectName ? `Prospect: ${body.prospectName}` : ''}
${body.prospectUrl ? `Profile URL: ${body.prospectUrl}` : ''}

Return a JSON object with this exact structure:
{
  "company": "company name",
  "signals": [
    {
      "type": "signal type (e.g. hiring, funding, expansion, new_product, leadership_change)",
      "strength": "strong|medium|weak",
      "summary": "one sentence describing the signal",
      "suggestedFramework": "A|B|C|D",
      "relevance": "why this signal matters for outreach"
    }
  ],
  "companyOverview": "2-3 sentence company description",
  "outreachAngle": "best overall angle for cold outreach"
}

Include 3-6 signals. Be specific and actionable. Return only valid JSON, no markdown.
`;

    const aiResponse = await chatComplete(tenant.id, tenant.aiProvider, [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ]);

    let parsed: unknown;
    try {
      parsed = JSON.parse(aiResponse.content);
    } catch {
      parsed = { raw: aiResponse.content };
    }

    await track({
      tenantId: tenant.id,
      userId: user.id,
      eventType: 'signal_researched',
      feature: 'research',
      tokensIn: aiResponse.tokensIn,
      tokensOut: aiResponse.tokensOut,
      aiProvider: tenant.aiProvider,
      aiModel: aiResponse.model,
      metadata: {
        prospectCompany: body.company,
        signalCount: Array.isArray((parsed as { signals?: unknown[] })?.signals)
          ? (parsed as { signals: unknown[] }).signals.length
          : 0,
      },
    });

    return reply.send({ data: parsed, model: aiResponse.model });
  });
}
