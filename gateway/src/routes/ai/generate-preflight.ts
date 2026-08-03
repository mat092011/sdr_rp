/**
 * Reports what the evidence supports, without generating anything.
 *
 * The admission verdict previously only appeared alongside the result, so a
 * seller learned their signal was pointed at the wrong recipient *after* spending
 * a generation — and, on a demo plan, one of three daily slots.
 *
 * Deliberately outside the demo-limit and token-budget guards: there is no AI
 * call here, nothing is written, and charging for the answer would defeat the
 * purpose of asking before committing.
 *
 * Runs the same `resolveGenerationEvidence` the generation routes use, so the
 * preflight cannot promise something the real request then contradicts.
 */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { requireTenantConsistency } from '../../plugins/guards.js';
import { resolveGenerationEvidence } from '../../services/generation-evidence.service.js';

const schema = z.object({
  // Title is what owner-fit turns on, so it is required here even though the
  // generation routes tolerate a thin request.
  prospectTitle: z.string().min(1),
  prospectName: z.string().default(''),
  prospectCompany: z.string().default(''),
  signal: z.string().optional(),
  researchRunId: z.string().uuid().optional(),
  signalId: z.string().optional(),
  socialProof: z.string().optional(),
});

export async function generatePreflightRoutes(fastify: FastifyInstance) {
  fastify.post(
    '/ai/generate-preflight',
    {
      preHandler: [requireTenantConsistency()],
      // Called as the form is filled in, so the ceiling is higher than a
      // generation route's — but still bounded, since it hits the DB.
      config: { rateLimit: { max: 60, timeWindow: '1 minute' } },
    },
    async (request, reply) => {
      const body = schema.parse(request.body);
      const { tenant, user } = request;

      const evidence = await resolveGenerationEvidence(tenant, user.id, body);

      return reply.send({
        admission: evidence.admission,
        // Named rather than id'd: this is for a human deciding whether to
        // proceed, not for a follow-up request.
        capability: evidence.capability.capability
          ? { name: evidence.capability.capability.name, fit: evidence.capability.fit }
          : null,
        uncoveredWorkflows: evidence.capability.uncoveredWorkflows,
        proofFit: evidence.proof.fit,
        guidance: evidence.guidance,
        notices: evidence.notices,
        hasProof: evidence.proofLines.length > 0,
        signalResolved: evidence.signalCtx.resolved,
        allowedSequenceLength: evidence.allowedSequenceLength,
        // Whether a blocking verdict would actually stop generation, so the UI
        // can distinguish "this will be refused" from "this is a warning".
        gateEnabled: evidence.gateEnabled,
        willSuppress: evidence.shouldSuppress,
      });
    },
  );
}
