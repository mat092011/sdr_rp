/**
 * Assembles the evidence behind one generation request: the signal, the
 * capability that covers it, at most one proof unit, and the admission verdict.
 *
 * Extracted because three callers now need the identical answer — the two
 * generation routes and the preflight endpoint — and the whole point of this
 * effort was that two paths doing the same job in slightly different ways is how
 * quality silently diverges. One implementation, or it will drift again.
 *
 * Contains no AI call and no writes, so the preflight can run it freely without
 * spending a generation or a demo-limit slot.
 */
import { getDb } from '../lib/db.js';
import { listAccountNotes, accountNotesToLines } from './account-notes.service.js';
import { logger } from '../lib/logger.js';
import type { TenantContext } from '../types/index.js';
import type { CampaignContext } from './campaign.service.js';
import { resolveSignalContext, type ResolvedSignalContext } from './signal-context.service.js';
import { evaluateAdmission, allowedSequenceLength, type AdmissionDecision } from './admission.service.js';
import {
  listBuyerSegments,
  selectSegment,
  segmentToLines,
  type SegmentSelection,
} from './buyer-segment.service.js';
import {
  listCapabilities,
  listProofUnits,
  selectCapability,
  selectProof,
  capabilityToLines,
  proofToLines,
  type CapabilitySelection,
  type ProofSelection,
} from './capability.service.js';

export interface EvidenceRequest {
  prospectName: string;
  prospectTitle: string;
  prospectCompany: string;
  signal?: string;
  researchRunId?: string;
  signalId?: string;
  socialProof?: string;
  senderName?: string;
  senderTitle?: string;
}

/**
 * Advisory notices about the evidence behind a generation.
 *
 * Deliberately not blocking. A mediocre capability match or missing proof makes
 * for a weaker email, not an unsafe one, so the seller gets the copy and is told
 * what it rests on. Only the admission verdict blocks, and only behind a flag.
 */
export type EvidenceNotice =
  /** Reviewed capabilities exist, but nothing identified which one applies. */
  | 'capability_unmatched'
  /** A capability was chosen, but the signal did not confirm it covers this work. */
  | 'capability_adjacent'
  /** Nothing in the proof library to cite. */
  | 'proof_none'
  /** Proof cited, but comparability to this prospect is unproven. */
  | 'proof_adjacent'
  /** Proof exists, but none of it fits the selected capability, so none was used. */
  | 'proof_omitted'
  /** The signal was never confirmed against a live source. */
  | 'signal_unverified'
  /** Company-wide news with no line to this recipient's work. */
  | 'signal_generic'
  /** Typed only as free text the seller entered, so nothing verified it. */
  | 'signal_manual'
  /** No second-order consequence, so the event is a fact rather than a reason. */
  | 'signal_no_consequence';

export interface GenerationEvidence {
  signalCtx: ResolvedSignalContext;
  capability: CapabilitySelection;
  proof: ProofSelection;
  admission: AdmissionDecision;
  /** Prompt lines for the capability; empty when none was selected. */
  capabilityLines: string[];
  /** Prompt lines for admitted proof; empty when proof was omitted. */
  proofLines: string[];
  /** How many touches the evidence can carry. */
  allowedSequenceLength: number;
  /** Who the recipient is, and what their week looks like. */
  segment: SegmentSelection;
  /** Prompt lines describing the buyer; empty when no segment matched. */
  segmentLines: string[];
  /** What the team already knows about this account; empty when nothing recorded. */
  accountLines: string[];
  /** Advisory notices for the seller. Never a reason to withhold copy. */
  notices: EvidenceNotice[];
  /** Capability actually referenced, so the UI can name it. */
  capabilityName: string | null;
  /** Where the proof in this email came from — registry, the form, or nowhere. */
  proofSource: 'registry' | 'manual' | 'none';
  /**
   * What the pipeline actually chose, for the seller-visible diagnostic. The UI
   * previously reported "no reviewed capability identified" on emails that
   * plainly described one, because it had no way to see the fallback path.
   */
  selection: {
    capabilityId: string | null;
    capabilityName: string | null;
    capabilityMode: string;
    segmentId: string | null;
    segmentName: string | null;
    proofId: string | null;
    proofSource: 'registry' | 'manual' | 'none';
  };
  /** True when the tenant opted into suppression. */
  gateEnabled: boolean;
  /** True when the verdict is blocking AND the gate is on. */
  shouldSuppress: boolean;
}

/**
 * Resolve everything about the evidence, without generating anything.
 *
 * `now` is injected so callers control the clock and staleness stays testable.
 */
export async function resolveGenerationEvidence(
  tenant: TenantContext,
  userId: string,
  body: EvidenceRequest,
  now: Date = new Date(),
): Promise<GenerationEvidence> {
  const signalCtx = await resolveSignalContext(
    { researchRunId: body.researchRunId, signalId: body.signalId, manualSignal: body.signal },
    tenant.id,
    userId,
  );

  const [capabilities, proofUnits, segments, accountNotes] = await Promise.all([
    listCapabilities(tenant.id, { status: 'reviewed' }),
    listProofUnits(tenant.id, { status: 'reviewed' }),
    listBuyerSegments(tenant.id, { status: 'reviewed' }),
    listAccountNotes(tenant.id, body.prospectCompany),
  ]);

  // Who we are writing to. Resolved from the recipient's title alone, which
  // makes it the one evidence source present even when no signal was supplied.
  const segment = selectSegment(
    segments,
    body.prospectTitle,
    signalCtx.signal?.type ? [signalCtx.signal.type] : [],
  );

  // The segment's capability links go in as links, not as workflow strings. The
  // previous version looked the linked capabilities up, extracted their
  // `supported_workflows`, and intersected that back against the same rows — so
  // a link to a capability with no workflows resolved to nothing, and ticking
  // the boxes in the admin UI had no effect at all.
  const capability = selectCapability(
    capabilities,
    signalCtx.signal?.candidateWorkflows ?? [],
    body.prospectTitle,
    segment.segment?.capabilityIds ?? [],
  );
  const proof = selectProof(proofUnits, capability.capability?.id ?? null);

  const admission = evaluateAdmission({
    recipientTitle: body.prospectTitle,
    signal: signalCtx.signal ?? null,
    hasManualSignal: !!body.signal && !signalCtx.resolved,
    hasProof: !!body.socialProof || proof.fit === 'exact' || proof.fit === 'adjacent',
    // Only a populated registry can produce a meaningful fit; see
    // capability.service on why an empty one must not read as a mismatch.
    capabilityFit: capability.evaluated ? capability.fit : undefined,
    now,
  });

  // When selection cannot name one capability, offer the reviewed set as a
  // closed menu rather than nothing. Removing tenants.about was right, but
  // shipping it while this path returned nothing left the model with no product
  // description at all — testing produced emails that described the buyer's week
  // and never said what the product does. A bounded list of approved claims is
  // not the marketing narrative: every option has already been reviewed, and the
  // model chooses among them instead of mining prose for one.
  const capabilityMenu =
    !capability.capability && capabilities.length > 0
      ? [
          'Approved product capabilities — choose the ONE that fits this buyer\'s work and claim nothing beyond it:',
          ...capabilities.map((c) => {
            const mechanism = [c.userAction, c.systemAction, c.output].filter(Boolean).join(' -> ');
            return `- ${c.name}${mechanism ? `: ${mechanism}` : ''}`;
          }),
          'If none of them fits this recipient, say less rather than stretching one to fit.',
        ]
      : [];

  const capabilityLines = capability.capability
    ? capabilityToLines(capability.capability)
    : capabilityMenu;
  // Weak and mismatched proof is dropped rather than hedged: vague proof invites
  // implying a result that cannot be shown, which measured worse than no proof.
  const proofLines =
    proof.proof && (proof.fit === 'exact' || proof.fit === 'adjacent')
      ? proofToLines(proof.proof, proof.fit)
      : [];

  const gateEnabled = tenant.settings?.features?.admissionGate === true;

  const notices: EvidenceNotice[] = [];
  if (capability.evaluated && !capability.capability) notices.push('capability_unmatched');
  else if (capability.capability && capability.fit === 'adjacent') notices.push('capability_adjacent');
  // Signal quality is reported, never enforced. A thin signal makes a weaker
  // email, not an unsafe one, and the seller is the one who decides whether to
  // send it — so these say what is missing and get out of the way.
  const sig = signalCtx.signal;
  if (sig) {
    if (sig.verified === false) notices.push('signal_unverified');
    if (sig.directness === 'generic') notices.push('signal_generic');
    if (!sig.secondOrderConsequence) notices.push('signal_no_consequence');
  } else if (body.signal) {
    notices.push('signal_manual');
  }

  // A hand-typed social proof is the seller's own call; do not second-guess it.
  if (!body.socialProof) {
    if (proof.fit === 'none') notices.push('proof_none');
    else if (proof.fit === 'adjacent') notices.push('proof_adjacent');
    else if (proof.fit === 'weak' || proof.fit === 'mismatched') notices.push('proof_omitted');
  }

  const segmentLines =
    segment.segment && segment.fit !== 'none' ? segmentToLines(segment.segment, segment.fit) : [];
  const accountLines = accountNotesToLines(accountNotes);

  const proofSource: 'registry' | 'manual' | 'none' =
    proofLines.length > 0 ? 'registry' : body.socialProof ? 'manual' : 'none';

  return {
    notices,
    proofSource,
    selection: {
      capabilityId: capability.capability?.id ?? null,
      capabilityName: capability.capability?.name ?? null,
      capabilityMode: capability.mode,
      segmentId: segment.segment?.id ?? null,
      segmentName: segment.segment?.name ?? null,
      proofId: proof.proof?.id ?? null,
      proofSource,
    },
    capabilityName: capability.capability?.name ?? null,
    segment,
    segmentLines,
    accountLines,
    signalCtx,
    capability,
    proof,
    admission,
    capabilityLines,
    proofLines,
    allowedSequenceLength: allowedSequenceLength(admission),
    gateEnabled,
    shouldSuppress: gateEnabled && admission.blocking,
  };
}

/**
 * The shared prompt context both generation routes send.
 *
 * Order is meaningful: identity, then the signal, then what the product can
 * claim, then proof. Campaign fields come last as background — they were the
 * only product context before the registry existed and remain the fallback.
 *
 * `tenants.about` is deliberately absent. It used to be injected whenever no
 * capability matched, and because it was then the only product description in
 * context, the model picked a capability out of the marketing narrative — six of
 * seven hard failures in the 2026-08-01 run, plus the "blank AI canvas" and
 * "senior-quality" phrasings the prompts ban precisely because they live there.
 * A vacuum filled with positioning is worse than a vacuum: the buyer segment and
 * the capability registry are the supported ways to say what the product does,
 * and if neither has anything, the honest output is a narrower email.
 */
export function buildContextLines(
  body: EvidenceRequest,
  evidence: GenerationEvidence,
  campaignCtx?: CampaignContext | null,
  options: { signalFallback?: string; proofFallback?: string } = {},
): string {
  // With no signal at all, say so explicitly and forbid the substitute. Leaving
  // the section out entirely read to the model as "nothing to mention here", and
  // it supplied its own premise — a blank-signal request produced "when finance
  // is pulled into a strategic account conversation", an event nobody reported.
  const signalLines = evidence.signalCtx.lines.length
    ? evidence.signalCtx.lines
    : [
        options.signalFallback ?? 'Trigger/Signal: none supplied.',
        'NO EVENT WAS SUPPLIED. Do not state or imply that anything happened at their company, do not describe a situation they are in, and do not give a reason this moment is timely. Write role-level relevance only, from the recipient\'s title.',
      ];

  const noProofAtAll = evidence.proofLines.length === 0 && !body.socialProof;

  // No capability and no segment means there is nothing reviewed to say about
  // the product or the buyer. Say that, rather than leaving the model to fill
  // the gap — which is what it did when tenants.about was the fallback.
  const nothingReviewed = evidence.capabilityLines.length === 0 && evidence.segmentLines.length === 0;

  return [
    `Prospect: ${body.prospectName}, ${body.prospectTitle} at ${body.prospectCompany}`,
    // The buyer block sits with the signal, not with the product: it is part of
    // what is known about them, and carries the same "what this does not
    // establish" discipline.
    ...evidence.segmentLines,
    ...evidence.accountLines,
    ...signalLines,
    ...evidence.capabilityLines,
    ...evidence.proofLines,
    body.socialProof ? `Social proof to use: ${body.socialProof}` : '',
    noProofAtAll ? (options.proofFallback ?? '') : '',
    body.senderName ? `Sender: ${body.senderName}${body.senderTitle ? `, ${body.senderTitle}` : ''}` : '',
    campaignCtx?.productName ? `Product: ${campaignCtx.productName}` : '',
    campaignCtx?.productDescription ? `What it does: ${campaignCtx.productDescription}` : '',
    campaignCtx?.productCapabilities?.length
      ? `Supported capabilities (only claim these): ${campaignCtx.productCapabilities.join('; ')}`
      : '',
    campaignCtx?.painPoints?.length ? `Pain points addressed: ${campaignCtx.painPoints.join('; ')}` : '',
    campaignCtx?.icp?.titles?.length ? `ICP titles: ${campaignCtx.icp.titles.join('; ')}` : '',
    campaignCtx?.commonObjections?.length ? `Known objections: ${campaignCtx.commonObjections.join('; ')}` : '',
    nothingReviewed
      ? 'No reviewed capability and no reviewed buyer segment applies to this recipient. Describe only what the supplied evidence supports, name no product capability you were not given, and keep the message short rather than filling it out.'
      : '',
    // Buyer context is there to make the problem recognisable, not to replace the
    // offer. Adding the segment block without this produced emails that described
    // the recipient's week accurately and never mentioned the product at all.
    evidence.capabilityLines.length > 0
      ? 'REQUIRED: one plain sentence stating what the product does for them, in the words above. Describing their situation without naming the offer is a failed email, however well observed it is.'
      : '',
    campaignCtx?.toneStyle ? `Preferred tone: ${campaignCtx.toneStyle}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

/**
 * Persist the approved brief and return its id.
 *
 * Records the exact `contextText` the model was given, not just the evidence
 * references: prompt text and campaign context also move, so references alone
 * only approximate what happened. This is what makes a past generation
 * reproducible and lets prompt/model comparisons run on identical briefs.
 *
 * Never throws — losing a brief row must not fail the user's generation. Returns
 * null on failure so the caller can carry on without one.
 */
export async function persistBrief(
  tenant: TenantContext,
  userId: string,
  evidence: GenerationEvidence,
  details: {
    feature: 'generate' | 'sequences';
    contextText: string;
    campaignId?: string;
    researchRunId?: string;
    framework?: string;
    promptKey?: string;
    model?: string;
  },
): Promise<string | null> {
  try {
    // Kysely throws rather than returning an error object, so the try/catch is
    // the only failure path here.
    const row = await getDb()
      .insertInto('message_briefs')
      .values({
        tenant_id: tenant.id,
        user_id: userId,
        campaign_id: details.campaignId ?? null,
        research_run_id: details.researchRunId ?? null,
        signal_id: evidence.signalCtx.signalId ?? null,
        capability_id: evidence.capability.capability?.id ?? null,
        proof_id: evidence.proof.proof?.id ?? null,
        feature: details.feature,
        framework: details.framework ?? null,
        admission_status: evidence.admission.status,
        evidence_level: evidence.admission.evidenceLevel,
        owner_fit: evidence.admission.ownerFit,
        capability_fit: evidence.capability.evaluated ? evidence.capability.fit : null,
        proof_fit: evidence.proof.fit,
        allowed_sequence_length: evidence.allowedSequenceLength,
        context_text: details.contextText,
        prompt_key: details.promptKey ?? null,
        model: details.model ?? null,
      })
      .returning('id')
      .executeTakeFirst();

    if (!row) {
      logger.error({ feature: details.feature }, 'failed to persist message brief: no row returned');
      return null;
    }
    return row.id;
  } catch (err) {
    logger.error({ err, feature: details.feature }, 'failed to persist message brief');
    return null;
  }
}

/** Telemetry fields every generation route reports, so they stay consistent. */
export function evidenceTelemetry(evidence: GenerationEvidence): Record<string, unknown> {
  return {
    signalResolved: evidence.signalCtx.resolved,
    signalId: evidence.signalCtx.signalId,
    admissionStatus: evidence.admission.status,
    admissionReason: evidence.admission.reasonCode,
    evidenceLevel: evidence.admission.evidenceLevel,
    ownerFit: evidence.admission.ownerFit,
    capabilityId: evidence.capability.capability?.id,
    capabilityFit: evidence.capability.evaluated ? evidence.capability.fit : undefined,
    // Which rule chose it. Without this the seller-visible diagnosis could say
    // "no reviewed capability identified" while the copy plainly described one.
    capabilitySelectionMode: evidence.capability.mode,
    segmentId: evidence.segment.segment?.id,
    segmentFit: evidence.segment.evaluated ? evidence.segment.fit : undefined,
    proofId: evidence.proof.proof?.id,
    proofFit: evidence.proof.fit,
    // proofFit grades the registry only, so a request that pasted exact proof
    // into the form still telemetered 'none' and the dashboard could not tell an
    // empty library from an unused one.
    proofSource: evidence.proofSource,
    gateEnabled: evidence.gateEnabled,
  };
}
