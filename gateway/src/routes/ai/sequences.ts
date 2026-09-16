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
import {
  enforceDemoLimit,
  enforceDemoUserQuota,
  enforceDemoUserTokenBudget,
  enforceTokenBudget,
} from '../../plugins/demo.plugin.js';
import { requireTenantConsistency } from '../../plugins/guards.js';
import { getCampaign } from '../../services/campaign.service.js';
import { getAiPrompts } from '../../services/ai-prompts.service.js';
import { interpolate } from '../../services/train-prompts.service.js';
import { allowedSequenceLength } from '../../services/admission.service.js';
import {
  resolveGenerationEvidence,
  buildContextLines,
  evidenceTelemetry,
  persistBrief,
  proofMetricFor,
} from '../../services/generation-evidence.service.js';
import { saveGeneratedEmail } from '../../services/generated-email.service.js';
import { validateSequence, violationsToRepairHint, firstNameOf } from '../../services/output-validation.service.js';
import { sequenceLanguageInstruction } from '../../services/ai/language-instruction.js';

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
  senderName: z.string().optional(),
  senderTitle: z.string().optional(),
  campaignId: z.string().uuid().optional(),
  language: z.string().default('en'),
  // The draft this request was asked to replace. Verified against the caller's
  // own history before it is stored, so a forged id links nothing.
  regeneratedFromId: z.string().uuid().optional(),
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

    const prompts = await getAiPrompts();

    // Signal, capability, proof and the admission verdict, resolved once by the
    // service the preflight endpoint also uses so the two cannot disagree.
    const evidence = await resolveGenerationEvidence(tenant, user.id, body);
    const { admission, signalCtx, gateEnabled } = evidence;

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

    const contextLines = buildContextLines(body, evidence, campaignCtx, {
      signalFallback: 'Trigger/Signal: none provided.',
      proofFallback: 'Social proof: none — do not invent proof.',
    });

    // Reinforce the language directive at the system-prompt level too: the
    // sequence system prompt is dense with English rules/examples, so the
    // greeting and sign-off otherwise stay in English even when the body is
    // translated.
    const langInstruction = sequenceLanguageInstruction(body.language);
    const systemPrompt =
      interpolate(
        prompts.sequences_system ?? '',
        {
          // Resolved by the evidence service, so this route and the single-email
          // route cannot state different things about the same tenant. See
          // generation-evidence.service for why tenant.about only reaches the
          // model when nothing at all has been reviewed.
          tenantContext: evidence.tenantContextLine,
        },
        'sequences_system',
      ) + langInstruction;
    // Length follows the evidence, but only for tenants that opted in — turning
    // this on silently would drop a five-touch sequence to one for anyone whose
    // signal is thin, which is a decision to make deliberately.
    const variableSequences = tenant.settings?.features?.variableSequences === true;
    const expectedEmails = variableSequences
      ? Math.min(MAX_EMAILS, Math.max(1, allowedSequenceLength(admission)))
      : MAX_EMAILS;

    const userPrompt =
      interpolate(
        prompts.sequences_user_template ?? '',
        { context: contextLines, sequenceLength: String(expectedEmails) },
        'sequences_user_template',
      ) + langInstruction;

    const messages = [
      { role: 'system' as const, content: systemPrompt },
      { role: 'user' as const, content: userPrompt },
    ];

    // One bounded repair attempt covering both failure modes: unparseable output
    // (historically ~1 in 10 sequence calls came back empty) and output that
    // parses but breaks a mechanical rule. The second attempt is told exactly
    // what was wrong, since "try again" alone reproduces the same mistake.
    const validationCtx = {
      recipientFirstName: firstNameOf(body.prospectName),
      senderName: body.senderName,
      contextText: contextLines,
      proofMetric: proofMetricFor(evidence),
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
      // Unparseable or invalid after the repair attempt is not a delivered
      // sequence. Kept in telemetry, kept out of the demo quota — see the
      // matching branch in generate-emails.ts.
      eventType: sequence ? 'sequence_generated' : 'sequence_generation_failed',
      feature: 'sequences',
      tokensIn: aiResponse.tokensIn,
      tokensOut: aiResponse.tokensOut,
      costUsd: aiResponse.costUsd,
      aiProvider: aiResponse.provider,
      aiModel: aiResponse.model,
      metadata: {
        prospectCompany: body.prospectCompany,
        hasSignal: signalCtx.lines.length > 0,
        hasSocialProof: !!body.socialProof,
        emailCount: sequence ? sequence.sequence.length : 0,
        language: body.language,
        hasProspectEmail: !!body.prospectEmail,
        campaignId: body.campaignId,
        hasCampaignContext: !!campaignCtx,
        researchRunId: body.researchRunId,
        promptKey: 'sequences_system',
        retried,
        valid: !!sequence,
        // Recorded even when the gate is off: this is how the admission policy's
        // accuracy gets measured on real traffic before it is trusted to block.
        ...evidenceTelemetry(evidence),
        allowedSequenceLength: allowedSequenceLength(admission),
        // Which mechanical rules the model broke, so prompt regressions are
        // visible as a rising violation rate rather than as vague complaints.
        hardViolations: validation?.violations.filter((v) => v.severity === 'hard').map((v) => v.code),
        softViolations: validation?.violations.filter((v) => v.severity === 'soft').map((v) => v.code),
        aiMs,
      },
    });

    if (!sequence) {
      // Say which rule broke. "Try again" gave whoever hit this nothing to act
      // on and nothing to report, so two identical failures looked like one
      // flaky model rather than a reproducible contract mismatch.
      const brokenRules = validation?.violations.filter((v) => v.severity === 'hard').map((v) => v.code) ?? [];
      const reason = brokenRules.length ? `failed_validation: ${brokenRules.join(', ')}` : 'unparseable_output';
      request.log.warn(
        { reason, expectedEmails, brokenRules, prospectCompany: body.prospectCompany },
        'sequence generation failed after repair attempt',
      );
      return reply.status(502).send({
        error: {
          code: 'SEQUENCE_GENERATION_FAILED',
          message: 'The model did not return a usable sequence. Please try again.',
          reason,
          expectedEmails,
        },
      });
    }

    const briefId = await persistBrief(tenant, user.id, evidence, {
      feature: 'sequences',
      contextText: contextLines,
      prospectCompany: body.prospectCompany,
      prospectTitle: body.prospectTitle,
      campaignId: body.campaignId,
      researchRunId: body.researchRunId,
      // Omitted, not 'D'. Sequences have no framework; the column is nullable,
      // and a fabricated value made every sequence brief look like a framework-D
      // single email to anyone querying the table.
      promptKey: 'sequences_system',
      model: aiResponse.model,
    });

    // One row for the whole sequence: the seller judges the sequence, not touch
    // three, so a vote has one thing to attach to.
    const generationId = await saveGeneratedEmail({
      tenantId: tenant.id,
      userId: user.id,
      feature: 'sequences',
      emails: sequence.sequence.map((email) => ({
        position: email.email,
        sendDay: email.sendDay,
        type: email.type,
        subject: email.subject,
        body: email.body,
      })),
      messageBriefId: briefId,
      campaignId: body.campaignId,
      researchRunId: body.researchRunId,
      signalId: evidence.signalCtx.signalId,
      // No framework, for the reason persistBrief states: a fabricated 'D' made
      // every sequence look like a framework-D single email.
      language: body.language,
      prospectName: body.prospectName,
      prospectTitle: body.prospectTitle,
      prospectCompany: body.prospectCompany,
      prospectEmail: body.prospectEmail,
      model: aiResponse.model,
      promptKey: 'sequences_system',
      admissionStatus: admission.status,
      evidenceLevel: admission.evidenceLevel,
      regeneratedFromId: body.regeneratedFromId,
    });

    return reply.send({
      sequence: sequence.sequence,
      model: aiResponse.model,
      admission,
      briefId,
      generationId,
      notices: evidence.notices,
      guidance: evidence.guidance,
      capabilityName: evidence.capabilityName,
      selection: evidence.selection,
    });
  });
}
