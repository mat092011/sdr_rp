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
import {
  enforceDemoLimit,
  enforceDemoUserQuota,
  enforceDemoUserTokenBudget,
  enforceTokenBudget,
} from '../../plugins/demo.plugin.js';
import { requireTenantConsistency } from '../../plugins/guards.js';
import { getCampaign, saveCampaignEmail } from '../../services/campaign.service.js';
import { getAiPrompts } from '../../services/ai-prompts.service.js';
import { interpolate } from '../../services/train-prompts.service.js';
import {
  resolveGenerationEvidence,
  buildContextLines,
  evidenceTelemetry,
  persistBrief,
  proofMetricFor,
} from '../../services/generation-evidence.service.js';
import { saveGeneratedEmail } from '../../services/generated-email.service.js';
import { validateSingle, violationsToRepairHint, firstNameOf } from '../../services/output-validation.service.js';
import { variantCountFor, selectVariants } from '../../services/candidate-selection.service.js';
import { emailLanguageInstruction } from '../../services/ai/language-instruction.js';

const schema = z.object({
  prospectName: z.string().min(1),
  prospectTitle: z.string().min(1),
  prospectCompany: z.string().min(1),
  prospectEmail: z.string().email().optional(),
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
  language: z.string().default('en'),
  // The draft this request was asked to replace. Verified against the caller's
  // own history before it is stored, so a forged id links nothing.
  regeneratedFromId: z.string().uuid().optional(),
});

export async function generateEmailsRoutes(fastify: FastifyInstance) {
  fastify.post('/ai/generate-emails', { preHandler: [requireTenantConsistency()], config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (request, reply) => {
    await enforceDemoLimit('emails', request, reply);
    if (reply.sent) return;
    await enforceDemoUserQuota('emails', request, reply);
    if (reply.sent) return;
    await enforceTokenBudget(request, reply);
    if (reply.sent) return;
    await enforceDemoUserTokenBudget(request, reply);
    if (reply.sent) return;

    const body = schema.parse(request.body);
    const { tenant, user } = request;

    const campaign = body.campaignId ? await getCampaign(body.campaignId, tenant.id, user.id) : null;
    const campaignCtx = campaign?.context;

    const prompts = getAiPrompts();
    const frameworkKey = `generate_framework_${body.framework.toLowerCase()}`;
    const frameworkInstruction = prompts[frameworkKey] ?? '';

    // Resolved by the same service the sequence route and preflight use, so all
    // three agree on what the evidence supports.
    const evidence = await resolveGenerationEvidence(tenant, user.id, body);
    const { admission, gateEnabled } = evidence;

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

    // Inject the language directive into BOTH the system prompt (highest
    // priority, overrides the English examples/rules) and the tail of the user
    // prompt (recency). Belt-and-braces because the greeting/sign-off otherwise
    // tends to stay in English even when the body is translated.
    const langInstruction = emailLanguageInstruction(body.language);
    const systemPrompt = (prompts.generate_system ?? '') + langInstruction;
    const userPrompt = interpolate(prompts.generate_user_template ?? '', {
      context: contextLines,
      frameworkInstruction,
      // A boundary rather than a marketing narrative the model can mine for a
      // capability to pitch. Resolved by the evidence service so this route and
      // the sequence route cannot state different things about the same tenant.
      tenantContext: evidence.tenantContextLine,
    }, 'generate_user_template') + langInstruction;

    // Ask for alternatives in ONE call rather than N. The assembled context
    // dwarfs a 60-80 word email, so N separate calls would pay for it N times —
    // that, not the model tier, is where multi-candidate cost lives.
    const variantsEnabled = tenant.settings?.features?.multiCandidate === true;
    const wantVariants = variantCountFor(admission.evidenceLevel, variantsEnabled);

    const variantInstruction =
      wantVariants > 1
        ? `\n\nProduce ${wantVariants} genuinely different versions of this email, separated by a line containing only "---". Vary the angle or the opening, not just the wording — two versions saying the same thing differently are worth nothing to the seller. Every version must obey every rule above.`
        : '';

    const messages = [
      { role: 'system' as const, content: systemPrompt },
      { role: 'user' as const, content: userPrompt + variantInstruction },
    ];

    // This route returns prose rather than JSON, so validation is the only
    // structural check it has. One repair attempt, told exactly what broke.
    const validationCtx = {
      recipientFirstName: firstNameOf(body.prospectName),
      senderName: body.senderName,
      contextText: contextLines,
      proofMetric: proofMetricFor(evidence),
    };

    /**
     * Split a multi-variant response, and validate each part.
     *
     * A variant that breaks a hard rule is dropped rather than failing the whole
     * response — one bad alternative should not cost the seller a good primary.
     * The request only fails when nothing survives.
     */
    const splitAndValidate = (content: string) => {
      const parts =
        wantVariants > 1
          ? content.split(/^\s*---\s*$/m).map((p) => p.trim()).filter(Boolean)
          : [content];

      const variants = parts.map((body, i) => ({ index: i + 1, body }));
      const valid = variants.filter((variant) => validateSingle({ body: variant.body }, validationCtx).valid);
      // Report the primary's violations when nothing passed, so the repair hint
      // and telemetry describe a real failure rather than an empty set.
      const report = validateSingle({ body: variants[0]?.body ?? '' }, validationCtx);
      return { variants, valid, report };
    };

    const t0 = Date.now();
    let aiResponse = await aiApi.generateText(tenant.id, messages);
    let split = splitAndValidate(aiResponse.content);
    let validation = split.valid.length > 0 ? { valid: true, violations: [] } : split.report;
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
      split = splitAndValidate(aiResponse.content);
      validation = split.valid.length > 0 ? { valid: true, violations: [] } : split.report;
    }
    const aiMs = Date.now() - t0;

    // Drop alternatives that merely reword the primary: a false choice costs the
    // seller attention and told us nothing about which angle worked.
    const selection = selectVariants(split.valid);

    await track({
      tenantId: tenant.id,
      userId: user.id,
      // A draft that failed validation is not a delivered generation. Recorded
      // either way — the violation codes are the only measurement of how often
      // the validators reject real traffic — but under an event type the demo
      // quota does not count, so a seller is never charged for nothing.
      eventType: validation.valid ? 'email_generated' : 'email_generation_failed',
      feature: 'generate',
      tokensIn: aiResponse.tokensIn,
      tokensOut: aiResponse.tokensOut,
      costUsd: aiResponse.costUsd,
      aiProvider: aiResponse.provider,
      aiModel: aiResponse.model,
      metadata: {
        framework: body.framework,
        prospectCompany: body.prospectCompany,
        emailCount: body.framework === 'D' ? 5 : 1,
        campaignId: body.campaignId,
        language: body.language,
        hasProspectEmail: !!body.prospectEmail,
        hasCampaignContext: !!campaignCtx,
        hasSignal: evidence.signalCtx.lines.length > 0,
        researchRunId: body.researchRunId,
        promptKey: 'generate_system',
        ...evidenceTelemetry(evidence),
        retried,
        valid: validation.valid,
        hardViolations: validation.violations.filter((v) => v.severity === 'hard').map((v) => v.code),
        softViolations: validation.violations.filter((v) => v.severity === 'soft').map((v) => v.code),
        // Requested vs offered: the gap is how often the model returns a false
        // choice, which is what decides whether variants are worth their tokens.
        variantsRequested: wantVariants,
        variantsOffered: selection.kept.length,
        variantsDroppedDuplicate: selection.droppedAsDuplicate.length,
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
      prospectCompany: body.prospectCompany,
      prospectTitle: body.prospectTitle,
      campaignId: body.campaignId,
      researchRunId: body.researchRunId,
      framework: body.framework,
      promptKey: 'generate_system',
      model: aiResponse.model,
    });

    // The copy itself, kept for every generation rather than only the ones that
    // named a campaign. This is what a later review reads; campaign_emails below
    // stays as it was, because it is what the campaign screens read.
    const primary = selection.kept[0]?.body ?? aiResponse.content;
    const generationId = await saveGeneratedEmail({
      tenantId: tenant.id,
      userId: user.id,
      feature: 'generate',
      emails: [{ position: 1, body: primary }],
      alternatives: selection.kept.slice(1).map((variant, i) => ({ position: i + 2, body: variant.body })),
      messageBriefId: briefId,
      campaignId: body.campaignId,
      researchRunId: body.researchRunId,
      signalId: evidence.signalCtx.signalId,
      framework: body.framework,
      language: body.language,
      prospectName: body.prospectName,
      prospectTitle: body.prospectTitle,
      prospectCompany: body.prospectCompany,
      prospectEmail: body.prospectEmail,
      model: aiResponse.model,
      promptKey: 'generate_system',
      admissionStatus: admission.status,
      evidenceLevel: admission.evidenceLevel,
      regeneratedFromId: body.regeneratedFromId,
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
      // The primary stays in `content` so existing clients are unaffected;
      // alternatives are additive and absent when only one variant survived.
      content: primary,
      alternatives: selection.kept.slice(1).map((variant) => variant.body),
      framework: body.framework,
      model: aiResponse.model,
      briefId,
      // Null when the history write failed; the client then hides the vote
      // buttons rather than posting a vote that has nowhere to land.
      generationId,
      admission,
      // Advisory only. The seller gets the copy either way; these say what it
      // rests on, so a thin capability match or missing proof is visible instead
      // of being silently baked into confident-sounding text.
      notices: evidence.notices,
      guidance: evidence.guidance,
      capabilityName: evidence.capabilityName,
      selection: evidence.selection,
    });
  });
}
