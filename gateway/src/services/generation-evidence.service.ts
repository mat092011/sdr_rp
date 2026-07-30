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
import type { TenantContext } from '../types/index.js';
import type { CampaignContext } from './campaign.service.js';
import { resolveSignalContext, type ResolvedSignalContext } from './signal-context.service.js';
import { evaluateAdmission, allowedSequenceLength, type AdmissionDecision } from './admission.service.js';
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

  const [capabilities, proofUnits] = await Promise.all([
    listCapabilities(tenant.id, { status: 'reviewed' }),
    listProofUnits(tenant.id, { status: 'reviewed' }),
  ]);

  const capability = selectCapability(
    capabilities,
    signalCtx.signal?.candidateWorkflows ?? [],
    body.prospectTitle,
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

  const capabilityLines = capability.capability ? capabilityToLines(capability.capability) : [];
  // Weak and mismatched proof is dropped rather than hedged: vague proof invites
  // implying a result that cannot be shown, which measured worse than no proof.
  const proofLines =
    proof.proof && (proof.fit === 'exact' || proof.fit === 'adjacent')
      ? proofToLines(proof.proof, proof.fit)
      : [];

  const gateEnabled = tenant.settings?.features?.admissionGate === true;

  return {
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
 */
export function buildContextLines(
  body: EvidenceRequest,
  evidence: GenerationEvidence,
  campaignCtx?: CampaignContext | null,
  options: { signalFallback?: string; proofFallback?: string } = {},
): string {
  const signalLines = evidence.signalCtx.lines.length
    ? evidence.signalCtx.lines
    : options.signalFallback
      ? [options.signalFallback]
      : [];

  const noProofAtAll = evidence.proofLines.length === 0 && !body.socialProof;

  return [
    `Prospect: ${body.prospectName}, ${body.prospectTitle} at ${body.prospectCompany}`,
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
    campaignCtx?.toneStyle ? `Preferred tone: ${campaignCtx.toneStyle}` : '',
  ]
    .filter(Boolean)
    .join('\n');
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
    proofId: evidence.proof.proof?.id,
    proofFit: evidence.proof.fit,
    gateEnabled: evidence.gateEnabled,
  };
}
