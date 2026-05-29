/**
 * @deprecated Replaced by POST /ai/sequences (sequences.ts).
 * Remove once all frontend references are updated.
 * Frontend files still calling this endpoint:
 *   - frontend/src/api/gateway.ts (aiApi.generateEmails)
 *   - frontend/src/features/generate/GeneratePage.tsx
 *   - frontend/src/features/generate/ProspectForm.tsx
 *   - frontend/src/features/generate/EmailDraftPreview.tsx
 */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { chatComplete } from '../../services/ai.service.js';
import { track } from '../../services/usage.service.js';
import { enforceDemoLimit } from '../../plugins/demo.plugin.js';
import { requireTenantConsistency } from '../../plugins/guards.js';
import { getCampaign, saveCampaignEmail } from '../../services/campaign.service.js';
import { getAiPrompts } from '../../services/ai-prompts.service.js';
import { interpolate } from '../../services/train-prompts.service.js';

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

export async function generateEmailsRoutes(fastify: FastifyInstance) {
  fastify.post('/ai/generate-emails', { preHandler: [requireTenantConsistency()] }, async (request, reply) => {
    await enforceDemoLimit('emails', request, reply);
    if (reply.sent) return;

    const body = schema.parse(request.body);
    const { tenant, user } = request;

    const campaign = body.campaignId ? await getCampaign(body.campaignId, tenant.id) : null;
    const campaignCtx = campaign?.context;

    const prompts = await getAiPrompts();
    const frameworkKey = `generate_framework_${body.framework.toLowerCase()}`;
    const frameworkInstruction = prompts[frameworkKey] ?? '';

    const contextLines = [
      `Prospect: ${body.prospectName}, ${body.prospectTitle} at ${body.prospectCompany}`,
      body.signal ? `Trigger/Signal: ${body.signal}` : '',
      body.socialProof ? `Social proof to use: ${body.socialProof}` : '',
      body.senderName ? `Sender: ${body.senderName}${body.senderTitle ? `, ${body.senderTitle}` : ''}` : '',
      campaignCtx?.productName ? `Product: ${campaignCtx.productName}` : '',
      campaignCtx?.productDescription ? `What it does: ${campaignCtx.productDescription}` : '',
      campaignCtx?.painPoints?.length ? `Pain points addressed: ${campaignCtx.painPoints.join('; ')}` : '',
      campaignCtx?.toneStyle ? `Preferred tone: ${campaignCtx.toneStyle}` : '',
    ].filter(Boolean).join('\n');

    const systemPrompt = prompts.generate_system ?? '';
    const userPrompt = interpolate(prompts.generate_user_template ?? '', {
      context: contextLines,
      frameworkInstruction,
    });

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
