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
import { resolveSignalContext } from '../../services/signal-context.service.js';
import { evaluateAdmission } from '../../services/admission.service.js';
import { validateSingle, violationsToRepairHint } from '../../services/output-validation.service.js';
import {
  listCapabilities,
  listProofUnits,
  selectCapability,
  selectProof,
  capabilityToLines,
  proofToLines,
} from '../../services/capability.service.js';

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

    const signalCtx = await resolveSignalContext(
      { researchRunId: body.researchRunId, signalId: body.signalId, manualSignal: body.signal },
      tenant.id,
      user.id,
    );

    const [capabilities, proofUnits] = await Promise.all([
      listCapabilities(tenant.id, { status: 'reviewed' }),
      listProofUnits(tenant.id, { status: 'reviewed' }),
    ]);
    const capSel = selectCapability(
      capabilities,
      signalCtx.signal?.candidateWorkflows ?? [],
      body.prospectTitle,
    );
    const proofSel = selectProof(proofUnits, capSel.capability?.id ?? null);

    // Advisory unless tenant.settings.features.admissionGate is on — see the
    // sequence route for the rationale.
    const admission = evaluateAdmission({
      recipientTitle: body.prospectTitle,
      signal: signalCtx.signal ?? null,
      hasManualSignal: !!body.signal && !signalCtx.resolved,
      hasProof: !!body.socialProof || proofSel.fit === 'exact' || proofSel.fit === 'adjacent',
      capabilityFit: capSel.evaluated ? capSel.fit : undefined,
      now: new Date(),
    });
    const gateEnabled = tenant.settings?.features?.admissionGate === true;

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

    // See the sequence route: a reviewed capability supersedes tenant.about, and
    // weak/mismatched proof is omitted rather than hedged.
    const capabilityLines = capSel.capability ? capabilityToLines(capSel.capability) : [];
    const proofLines =
      proofSel.proof && (proofSel.fit === 'exact' || proofSel.fit === 'adjacent')
        ? proofToLines(proofSel.proof, proofSel.fit)
        : [];

    const contextLines = [
      `Prospect: ${body.prospectName}, ${body.prospectTitle} at ${body.prospectCompany}`,
      ...signalCtx.lines,
      ...capabilityLines,
      ...proofLines,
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
        proofLines.length && proofSel.proof && proofSel.proof.metricValue !== null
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
        hasSignal: signalCtx.lines.length > 0,
        signalResolved: signalCtx.resolved,
        signalId: signalCtx.signalId,
        researchRunId: body.researchRunId,
        promptKey: 'generate_system',
        admissionStatus: admission.status,
        admissionReason: admission.reasonCode,
        evidenceLevel: admission.evidenceLevel,
        ownerFit: admission.ownerFit,
        capabilityId: capSel.capability?.id,
        capabilityFit: capSel.evaluated ? capSel.fit : undefined,
        proofId: proofSel.proof?.id,
        proofFit: proofSel.fit,
        gateEnabled,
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
      admission,
    });
  });
}
