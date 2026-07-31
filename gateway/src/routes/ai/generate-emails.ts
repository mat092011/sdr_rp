/**
 * Single-email generation for the "Direct Insight" (A), "Problem-Agitate-Solve" (B)
 * and "Social Proof" (C) styles in the unified Generate page.
 * Multi-email sequences (the default "Email Sequence" style) are served by
 * POST /ai/sequences (sequences.ts). Both endpoints are intentionally retained.
 */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { aiApi } from '../../services/ai/ai-api.service.js';
import { track } from '../../services/usage.service.js';
import { enforceDemoLimit, enforceTokenBudget } from '../../plugins/demo.plugin.js';
import { requireTenantConsistency } from '../../plugins/guards.js';
import { getCampaign, saveCampaignEmail } from '../../services/campaign.service.js';
import { getAiPrompts } from '../../services/ai-prompts.service.js';
import { interpolate } from '../../services/train-prompts.service.js';
import { emailLanguageInstruction } from '../../services/ai/language-instruction.js';

const schema = z.object({
  prospectName: z.string().min(1),
  prospectTitle: z.string().min(1),
  prospectCompany: z.string().min(1),
  prospectEmail: z.string().email().optional(),
  signal: z.string().optional(),
  socialProof: z.string().optional(),
  framework: z.enum(['A', 'B', 'C', 'D']),
  senderName: z.string().optional(),
  senderTitle: z.string().optional(),
  campaignId: z.string().uuid().optional(),
  language: z.string().default('en'),
});

export async function generateEmailsRoutes(fastify: FastifyInstance) {
  fastify.post('/ai/generate-emails', { preHandler: [requireTenantConsistency()], config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (request, reply) => {
    await enforceDemoLimit('emails', request, reply);
    if (reply.sent) return;
    await enforceTokenBudget(request, reply);
    if (reply.sent) return;

    const body = schema.parse(request.body);
    const { tenant, user } = request;

    const campaign = body.campaignId ? await getCampaign(body.campaignId, tenant.id, user.id) : null;
    const campaignCtx = campaign?.context;

    const prompts = getAiPrompts();
    const frameworkKey = `generate_framework_${body.framework.toLowerCase()}`;
    const frameworkInstruction = prompts[frameworkKey] ?? '';

    const contextLines = [
      // Sender's own company/product context (from admin Profile). The sequence
      // path already injects this via its system prompt; the single-email path
      // previously omitted it, leaving Generate unable to describe the product
      // honestly when social proof didn't reveal the mechanism.
      tenant.about ? `About the sender's company (use to describe the product honestly): ${tenant.about}` : '',
      `Prospect: ${body.prospectName}, ${body.prospectTitle} at ${body.prospectCompany}`,
      body.signal ? `Trigger/Signal: ${body.signal}` : '',
      body.socialProof ? `Social proof to use: ${body.socialProof}` : '',
      body.senderName ? `Sender: ${body.senderName}${body.senderTitle ? `, ${body.senderTitle}` : ''}` : '',
      campaignCtx?.productName ? `Product: ${campaignCtx.productName}` : '',
      campaignCtx?.productDescription ? `What it does: ${campaignCtx.productDescription}` : '',
      campaignCtx?.painPoints?.length ? `Pain points addressed: ${campaignCtx.painPoints.join('; ')}` : '',
      campaignCtx?.toneStyle ? `Preferred tone: ${campaignCtx.toneStyle}` : '',
    ].filter(Boolean).join('\n');

    // Inject the language directive into BOTH the system prompt (highest
    // priority, overrides the English examples/rules) and the tail of the user
    // prompt (recency). Belt-and-braces because the greeting/sign-off otherwise
    // tends to stay in English even when the body is translated.
    const langInstruction = emailLanguageInstruction(body.language);
    const systemPrompt = (prompts.generate_system ?? '') + langInstruction;
    const userPrompt = interpolate(prompts.generate_user_template ?? '', {
      context: contextLines,
      frameworkInstruction,
      // Also expose tenant.about under its own placeholder so a DB prompt using
      // {{tenantContext}} resolves (it previously rendered empty because the var
      // was never provided). tenant.about is already part of {{context}} above.
      tenantContext: tenant.about ?? '',
    }, 'generate_user_template') + langInstruction;

    const t0 = Date.now();
    const aiResponse = await aiApi.generateText(tenant.id, [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ]);
    const aiMs = Date.now() - t0;

    await track({
      tenantId: tenant.id,
      userId: user.id,
      eventType: 'email_generated',
      feature: 'generate',
      tokensIn: aiResponse.tokensIn,
      tokensOut: aiResponse.tokensOut,
      aiProvider: aiResponse.provider,
      aiModel: aiResponse.model,
      metadata: {
        framework: body.framework,
        prospectCompany: body.prospectCompany,
        emailCount: body.framework === 'D' ? 5 : 1,
        campaignId: body.campaignId,
        language: body.language,
        hasProspectEmail: !!body.prospectEmail,
        aiMs,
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
