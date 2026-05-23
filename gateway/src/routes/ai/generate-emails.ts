import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { chatComplete } from '../../services/ai.service.js';
import { track } from '../../services/usage.service.js';
import { enforceDemoLimit } from '../../plugins/demo.plugin.js';
import { requireTenantConsistency } from '../../plugins/guards.js';
import { getCampaign, saveCampaignEmail } from '../../services/campaign.service.js';

const schema = z.object({
  prospectName: z.string().min(1),
  prospectTitle: z.string().min(1),
  prospectCompany: z.string().min(1),
  signal: z.string().optional(),
  socialProof: z.string().optional(),
  framework: z.enum(['A', 'B', 'C', 'D']),
  senderName: z.string().optional(),
  senderTitle: z.string().optional(),
  campaignId: z.string().uuid().optional(),
});

const FRAMEWORK_PROMPTS: Record<string, string> = {
  A: 'Write a short, direct cold email (under 100 words) that leads with a relevant insight about the prospect\'s company. No fluff, no lengthy intro.',
  B: 'Write a problem-agitate-solve cold email. Open by naming a pain the prospect likely faces, agitate it briefly, then position the solution.',
  C: 'Write a social-proof-led cold email. Open with a specific result you achieved for a similar company, then connect to the prospect.',
  D: 'Write a 5-touch email sequence (numbered 1-5). Each email should be distinct in angle: 1) insight, 2) pain, 3) social proof, 4) case study snippet, 5) breakup.',
};

export async function generateEmailsRoutes(fastify: FastifyInstance) {
  fastify.post('/ai/generate-emails', { preHandler: [requireTenantConsistency()] }, async (request, reply) => {
    await enforceDemoLimit('emails', request, reply);
    if (reply.sent) return;

    const body = schema.parse(request.body);
    const { tenant, user } = request;

    const campaign = body.campaignId ? await getCampaign(body.campaignId, tenant.id) : null;
    const campaignCtx = campaign?.context;

    const systemPrompt = `You are an expert B2B cold email copywriter. You write concise, personalized, conversion-focused cold emails. Never use generic openers like "I hope this finds you well." Always be specific.`;

    const userPrompt = `
Prospect: ${body.prospectName}, ${body.prospectTitle} at ${body.prospectCompany}
${body.signal ? `Trigger/Signal: ${body.signal}` : ''}
${body.socialProof ? `Social proof to use: ${body.socialProof}` : ''}
${body.senderName ? `Sender: ${body.senderName}${body.senderTitle ? `, ${body.senderTitle}` : ''}` : ''}
${campaignCtx?.productName ? `Product: ${campaignCtx.productName}` : ''}
${campaignCtx?.productDescription ? `What it does: ${campaignCtx.productDescription}` : ''}
${campaignCtx?.painPoints?.length ? `Pain points addressed: ${campaignCtx.painPoints.join('; ')}` : ''}
${campaignCtx?.toneStyle ? `Preferred tone: ${campaignCtx.toneStyle}` : ''}

${FRAMEWORK_PROMPTS[body.framework]}

Return ONLY the email(s) with no commentary. For Framework D, number each email clearly.
`;

    const aiResponse = await chatComplete(tenant.id, tenant.aiProvider, [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ]);

    await track({
      tenantId: tenant.id,
      userId: user.id,
      eventType: 'email_generated',
      feature: 'generate',
      tokensIn: aiResponse.tokensIn,
      tokensOut: aiResponse.tokensOut,
      aiProvider: tenant.aiProvider,
      aiModel: aiResponse.model,
      metadata: {
        framework: body.framework,
        prospectCompany: body.prospectCompany,
        emailCount: body.framework === 'D' ? 5 : 1,
        campaignId: body.campaignId,
      },
    });

    if (campaign) {
      try {
        await saveCampaignEmail(tenant.id, campaign.id, {
          prospectName: body.prospectName,
          prospectTitle: body.prospectTitle,
          prospectCompany: body.prospectCompany,
          framework: body.framework,
          content: aiResponse.content,
        });
      } catch (err) {
        request.log.error({ err, campaignId: campaign.id }, 'failed to persist campaign email');
      }
    }

    return reply.send({
      content: aiResponse.content,
      framework: body.framework,
      model: aiResponse.model,
    });
  });
}
