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
import {
  resolveGenerationEvidence,
  buildContextLines,
  evidenceTelemetry,
  persistBrief,
} from '../../services/generation-evidence.service.js';
import { validateSingle, violationsToRepairHint } from '../../services/output-validation.service.js';

const schema = z.object({
  prospectName: z.string().min(1),
  prospectTitle: z.string().min(1),
  prospectCompany: z.string().min(1),
  // Free-text signal. Still supported for hand-typed input, but a
  // researchRunId + signalId pair is preferred and takes precedence.
  signal: z.string().optional(),
  researchRunId: z.string().uuid().optional(),
  signalId: z.string().optional(),
  socialProof: z.string().optional(),
  framework: z.enum(['A', 'B', 'C', 'D']),
  senderName: z.string().optional(),
  senderTitle: z.string().optional(),
  campaignId: z.string().uuid().optional(),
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

    const prompts = await getAiPrompts();
    const frameworkKey = `generate_framework_${body.framework.toLowerCase()}`;
    const frameworkInstruction = prompts[frameworkKey] ?? '';

    // Resolved by the same service the sequence route and preflight use, so all
    // three agree on what the evidence supports.
    const evidence = await resolveGenerationEvidence(tenant, user.id, body);
    const { admission, proof: proofSel, gateEnabled } = evidence;

    if (gateEnabled && admission.blocking) {
      await track({
        tenantId: tenant.id,
        userId: user.id,
        eventType: 'email_generated',
        feature: 'generate',
        tokensIn: 0,
        tokensOut: 0,
        metadata: {
          framework: body.framework,
          prospectCompany: body.prospectCompany,
          emailCount: 0,
          campaignId: body.campaignId,
          admissionStatus: admission.status,
          admissionReason: admission.reasonCode,
          evidenceLevel: admission.evidenceLevel,
          ownerFit: admission.ownerFit,
          suppressed: true,
        },
      });
      return reply.send({ admission, content: null, framework: body.framework, model: null });
    }

    const contextLines = buildContextLines(body, evidence, campaignCtx);

    const systemPrompt = prompts.generate_system ?? '';
    const userPrompt = interpolate(prompts.generate_user_template ?? '', {
      context: contextLines,
      frameworkInstruction,
    });

    const messages = [
      { role: 'system' as const, content: systemPrompt },
      { role: 'user' as const, content: userPrompt },
    ];

    // This route returns prose rather than JSON, so validation is the only
    // structural check it has. One repair attempt, told exactly what broke.
    const validationCtx = {
      recipientFirstName: body.prospectName,
      senderName: body.senderName,
      contextText: contextLines,
      proofMetric:
        evidence.proofLines.length && proofSel.proof && proofSel.proof.metricValue !== null
          ? { value: proofSel.proof.metricValue, unit: proofSel.proof.metricUnit }
          : null,
    };

    const t0 = Date.now();
    let aiResponse = await aiApi.generateText(tenant.id, messages);
    let validation = validateSingle({ body: aiResponse.content }, validationCtx);
    let retried = false;

    if (!validation.valid) {
      retried = true;
      const hint = violationsToRepairHint(validation.violations);
      request.log.warn(
        { tenantId: tenant.id, violations: validation.violations.filter((v) => v.severity === 'hard').map((v) => v.code) },
        'email output rejected; retrying once with repair instructions',
      );
      aiResponse = await aiApi.generateText(tenant.id, [
        ...messages,
        { role: 'assistant' as const, content: aiResponse.content },
        {
          role: 'user' as const,
          content: `Your previous output broke these hard rules:\n${hint}\n\nRewrite the email fixing every one. Do not introduce new facts, names or numbers.`,
        },
      ]);
      validation = validateSingle({ body: aiResponse.content }, validationCtx);
    }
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
        hasCampaignContext: !!campaignCtx,
        hasSignal: evidence.signalCtx.lines.length > 0,
        researchRunId: body.researchRunId,
        promptKey: 'generate_system',
        ...evidenceTelemetry(evidence),
        retried,
        valid: validation.valid,
        hardViolations: validation.violations.filter((v) => v.severity === 'hard').map((v) => v.code),
        softViolations: validation.violations.filter((v) => v.severity === 'soft').map((v) => v.code),
        aiMs,
      },
    });

    // Fail closed rather than handing over copy that broke a mechanical rule —
    // the seller cannot see what is wrong with it, and a missing greeting name or
    // a leaked placeholder is worse in an inbox than a retry.
    if (!validation.valid) {
      return reply.status(502).send({
        error: {
          code: 'EMAIL_FAILED_VALIDATION',
          message: 'The generated email did not meet the required checks. Please try again.',
        },
      });
    }

    // Persisted only after validation passes: a brief records an approved decision
    // that actually produced copy, not an attempt.
    const briefId = await persistBrief(tenant, user.id, evidence, {
      feature: 'generate',
      contextText: contextLines,
      campaignId: body.campaignId,
      researchRunId: body.researchRunId,
      framework: body.framework,
      promptKey: 'generate_system',
      model: aiResponse.model,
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
      briefId,
      admission,
    });
  });
}
