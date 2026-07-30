/**
 * Multi-email sequence generation (the default "Email Sequence" style in Generate).
 *
 * Prompts live in ai_prompts (`sequences_system`, `sequences_user_template`) and are
 * read at request time — they used to be built in this file, which meant the
 * super-admin prompt editor showed fields that could never affect runtime.
 *
 * Context assembly mirrors generate-emails.ts so both paths feed the model the
 * same campaign/tenant facts.
 */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { aiApi } from '../../services/ai/ai-api.service.js';
import { track } from '../../services/usage.service.js';
import { enforceDemoLimit, enforceTokenBudget } from '../../plugins/demo.plugin.js';
import { requireTenantConsistency } from '../../plugins/guards.js';
import { getCampaign } from '../../services/campaign.service.js';
import { getAiPrompts } from '../../services/ai-prompts.service.js';
import { interpolate } from '../../services/train-prompts.service.js';
import { resolveSignalContext } from '../../services/signal-context.service.js';
import { evaluateAdmission, allowedSequenceLength } from '../../services/admission.service.js';
import { validateSequence, violationsToRepairHint } from '../../services/output-validation.service.js';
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
  senderName: z.string().optional(),
  senderTitle: z.string().optional(),
  campaignId: z.string().uuid().optional(),
});

const MAX_EMAILS = 5;

/**
 * Output envelope. Replaces a raw JSON.parse plus a length check, which let a
 * structurally broken sequence (missing subject, empty body, wrong shape) reach
 * the user as long as the array happened to have five entries.
 */
const sequenceEmailSchema = z.object({
  email: z.number().int().min(1).max(MAX_EMAILS),
  sendDay: z.number().int().min(1),
  type: z.enum(['Problem Email', 'Bubble Up', 'Make It Real', 'Second Problem', 'Breakup']),
  subject: z.string().min(1),
  body: z.string().min(1),
});

/**
 * Built per request: the expected count now depends on how much distinct
 * evidence there is, so it cannot be a module-level constant.
 */
function sequenceResponseSchemaFor(expected: number) {
  return z.object({ sequence: z.array(sequenceEmailSchema).length(expected) });
}

// Models occasionally wrap JSON in a markdown fence despite being told not to.
// Strip it as a compatibility repair only — never as a substitute for validation.
function stripFence(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed.startsWith('```')) return trimmed;
  return trimmed.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
}

// Exported for unit testing — this is the guard that decides whether model
// output reaches the user, so it is tested directly rather than through a route.
export function parseSequence(
  raw: string,
  expected: number = MAX_EMAILS,
): { sequence: z.infer<typeof sequenceEmailSchema>[] } | null {
  if (!raw?.trim()) return null;
  let json: unknown;
  try {
    json = JSON.parse(stripFence(raw));
  } catch {
    return null;
  }
  const result = sequenceResponseSchemaFor(expected).safeParse(json);
  return result.success ? result.data : null;
}

export async function sequencesRoutes(fastify: FastifyInstance) {
  fastify.post('/ai/sequences', { preHandler: [requireTenantConsistency()] }, async (request, reply) => {
    await enforceDemoLimit('emails', request, reply);
    if (reply.sent) return;
    await enforceTokenBudget(request, reply);
    if (reply.sent) return;

    const body = schema.parse(request.body);
    const { tenant, user } = request;

    const campaign = body.campaignId ? await getCampaign(body.campaignId, tenant.id, user.id) : null;
    const campaignCtx = campaign?.context;

    const prompts = await getAiPrompts();

    const signalCtx = await resolveSignalContext(
      { researchRunId: body.researchRunId, signalId: body.signalId, manualSignal: body.signal },
      tenant.id,
      user.id,
    );

    // Pick the one capability that covers the work this signal points at, and at
    // most one proof unit scoped to it. Both are set operations over reviewed
    // rows — see capability.service.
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

    // Decide whether the evidence can support a useful email before asking for
    // copy. Advisory unless the tenant opts into enforcement (see below), so the
    // decision can be observed on real traffic before it starts blocking.
    const admission = evaluateAdmission({
      recipientTitle: body.prospectTitle,
      signal: signalCtx.signal ?? null,
      hasManualSignal: !!body.signal && !signalCtx.resolved,
      hasProof: !!body.socialProof || proofSel.fit === 'exact' || proofSel.fit === 'adjacent',
      // Only pass a fit when the registry actually had something to match on.
      capabilityFit: capSel.evaluated ? capSel.fit : undefined,
      now: new Date(),
    });
    const gateEnabled = tenant.settings?.features?.admissionGate === true;

    if (gateEnabled && admission.blocking) {
      await track({
        tenantId: tenant.id,
        userId: user.id,
        eventType: 'sequence_generated',
        feature: 'sequences',
        tokensIn: 0,
        tokensOut: 0,
        metadata: {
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
      // 200, not an error: declining to write is a valid outcome the UI renders
      // as remediation rather than a failure.
      return reply.send({ admission, sequence: null, model: null });
    }

    // A reviewed capability is a precise account of what the product does, so it
    // supersedes the free-form tenant narrative. Weak/mismatched proof is
    // omitted entirely: vague proof invites the model to imply a result it
    // cannot show, which measured worse than having no proof at all.
    const capabilityLines = capSel.capability ? capabilityToLines(capSel.capability) : [];
    const proofLines =
      proofSel.proof && (proofSel.fit === 'exact' || proofSel.fit === 'adjacent')
        ? proofToLines(proofSel.proof, proofSel.fit)
        : [];

    const contextLines = [
      `Prospect: ${body.prospectName}, ${body.prospectTitle} at ${body.prospectCompany}`,
      ...(signalCtx.lines.length ? signalCtx.lines : ['Trigger/Signal: none provided.']),
      ...capabilityLines,
      ...proofLines,
      body.socialProof ? `Social proof to use: ${body.socialProof}` : '',
      proofLines.length === 0 && !body.socialProof ? 'Social proof: none — do not invent proof.' : '',
      body.senderName ? `Sender: ${body.senderName}${body.senderTitle ? `, ${body.senderTitle}` : ''}` : '',
      campaignCtx?.productName ? `Product: ${campaignCtx.productName}` : '',
      campaignCtx?.productDescription ? `What it does: ${campaignCtx.productDescription}` : '',
      campaignCtx?.productCapabilities?.length
        ? `Supported capabilities (only claim these): ${campaignCtx.productCapabilities.join('; ')}`
        : '',
      campaignCtx?.painPoints?.length ? `Pain points addressed: ${campaignCtx.painPoints.join('; ')}` : '',
      campaignCtx?.icp?.titles?.length ? `ICP titles: ${campaignCtx.icp.titles.join('; ')}` : '',
      campaignCtx?.commonObjections?.length ? `Known objections: ${campaignCtx.commonObjections.join('; ')}` : '',
      campaignCtx?.toneStyle ? `Preferred tone: ${campaignCtx.toneStyle}` : '',
    ].filter(Boolean).join('\n');

    // tenant.about is the fallback only. Once reviewed capabilities exist they
    // are the product's account of itself, and the marketing narrative stops
    // reaching buyer-facing copy (its phrases were converging across personas).
    const systemPrompt = interpolate(prompts.sequences_system ?? '', {
      tenantContext: capabilityLines.length
        ? 'COMPANY CONTEXT: see the reviewed product capability in the request below. Claim nothing beyond it.'
        : tenant.about ?? 'COMPANY CONTEXT: Not yet configured by admin.',
    });
    // Length follows the evidence, but only for tenants that opted in — turning
    // this on silently would drop a five-touch sequence to one for anyone whose
    // signal is thin, which is a decision to make deliberately.
    const variableSequences = tenant.settings?.features?.variableSequences === true;
    const expectedEmails = variableSequences
      ? Math.min(MAX_EMAILS, Math.max(1, allowedSequenceLength(admission)))
      : MAX_EMAILS;

    const userPrompt = interpolate(prompts.sequences_user_template ?? '', {
      context: contextLines,
      sequenceLength: String(expectedEmails),
    });

    const messages = [
      { role: 'system' as const, content: systemPrompt },
      { role: 'user' as const, content: userPrompt },
    ];

    // One bounded repair attempt covering both failure modes: unparseable output
    // (historically ~1 in 10 sequence calls came back empty) and output that
    // parses but breaks a mechanical rule. The second attempt is told exactly
    // what was wrong, since "try again" alone reproduces the same mistake.
    const validationCtx = {
      recipientFirstName: body.prospectName,
      senderName: body.senderName,
      contextText: contextLines,
      proofMetric:
        proofLines.length && proofSel.proof?.metricValue !== null && proofSel.proof
          ? { value: proofSel.proof.metricValue as number, unit: proofSel.proof.metricUnit }
          : null,
    };

    const t0 = Date.now();
    let aiResponse = await aiApi.generateText(tenant.id, messages, { expectJson: true });
    let sequence = parseSequence(aiResponse.content, expectedEmails);
    let validation = sequence
      ? validateSequence(
          sequence.sequence.map((e) => ({ position: e.email, subject: e.subject, body: e.body })),
          validationCtx,
          expectedEmails,
        )
      : null;
    let retried = false;

    if (!sequence || !validation?.valid) {
      retried = true;
      const hint = validation ? violationsToRepairHint(validation.violations) : '';
      request.log.warn(
        {
          tenantId: tenant.id,
          empty: !aiResponse.content?.trim(),
          violations: validation?.violations.filter((v) => v.severity === 'hard').map((v) => v.code),
        },
        'sequence output rejected; retrying once with repair instructions',
      );

      const repairMessages = hint
        ? [
            ...messages,
            { role: 'assistant' as const, content: aiResponse.content },
            {
              role: 'user' as const,
              content: `Your previous output broke these hard rules:\n${hint}\n\nRewrite the complete sequence fixing every one. Keep the same JSON structure. Do not introduce new facts, names or numbers.`,
            },
          ]
        : messages;

      aiResponse = await aiApi.generateText(tenant.id, repairMessages, { expectJson: true });
      sequence = parseSequence(aiResponse.content, expectedEmails);
      validation = sequence
        ? validateSequence(
            sequence.sequence.map((e) => ({ position: e.email, subject: e.subject, body: e.body })),
            validationCtx,
            expectedEmails,
          )
        : null;
    }
    const aiMs = Date.now() - t0;

    // Fail closed: invalid copy is worse than no copy, because the seller cannot
    // see what is wrong with it.
    if (sequence && validation && !validation.valid) sequence = null;

    await track({
      tenantId: tenant.id,
      userId: user.id,
      eventType: 'sequence_generated',
      feature: 'sequences',
      tokensIn: aiResponse.tokensIn,
      tokensOut: aiResponse.tokensOut,
      aiProvider: aiResponse.provider,
      aiModel: aiResponse.model,
      metadata: {
        prospectCompany: body.prospectCompany,
        hasSignal: signalCtx.lines.length > 0,
        hasSocialProof: !!body.socialProof,
        emailCount: sequence ? sequence.sequence.length : 0,
        campaignId: body.campaignId,
        hasCampaignContext: !!campaignCtx,
        signalResolved: signalCtx.resolved,
        signalId: signalCtx.signalId,
        researchRunId: body.researchRunId,
        promptKey: 'sequences_system',
        retried,
        valid: !!sequence,
        // Recorded even when the gate is off: this is how the admission policy's
        // accuracy gets measured on real traffic before it is trusted to block.
        admissionStatus: admission.status,
        admissionReason: admission.reasonCode,
        evidenceLevel: admission.evidenceLevel,
        ownerFit: admission.ownerFit,
        allowedSequenceLength: allowedSequenceLength(admission),
        capabilityId: capSel.capability?.id,
        capabilityFit: capSel.evaluated ? capSel.fit : undefined,
        proofId: proofSel.proof?.id,
        proofFit: proofSel.fit,
        gateEnabled,
        // Which mechanical rules the model broke, so prompt regressions are
        // visible as a rising violation rate rather than as vague complaints.
        hardViolations: validation?.violations.filter((v) => v.severity === 'hard').map((v) => v.code),
        softViolations: validation?.violations.filter((v) => v.severity === 'soft').map((v) => v.code),
        aiMs,
      },
    });

    if (!sequence) {
      return reply.status(502).send({
        error: {
          code: 'SEQUENCE_GENERATION_FAILED',
          message: 'The model did not return a usable sequence. Please try again.',
        },
      });
    }

    return reply.send({
      sequence: sequence.sequence,
      model: aiResponse.model,
      admission,
    });
  });
}
