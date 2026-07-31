import type { FastifyInstance } from 'fastify';
import { ROLES } from '../../lib/roles.js';
import { requireRole } from '../../plugins/guards.js';
import { getTrainPrompts } from '../../services/train-prompts.service.js';
import { getPromptsGeneratedAt, getPromptsVersion } from '../../services/global-prompts.js';

/**
 * Read-only. Train prompts live in the sdr_rp_prompts repo and deploy on their own pipeline, so
 * there is nothing to write here: the global PUT and the six per-tenant override routes were
 * removed along with the prompt tables. Every tenant now gets the same text.
 */
export async function trainPromptRoutes(fastify: FastifyInstance) {
  // GET /train-prompts — the active prompts, for the caller's tenant (identical for all tenants)
  fastify.get('/train-prompts', async (_request, reply) => {
    return reply.send(getTrainPrompts());
  });

  // GET /admin/train-prompts — same text plus provenance, for the read-only admin view
  fastify.get(
    '/admin/train-prompts',
    { preHandler: [requireRole(ROLES.OWNER)] },
    async (_request, reply) => {
      const prompts = getTrainPrompts();
      const updatedAt = getPromptsGeneratedAt();
      return reply.send({
        promptsVersion: getPromptsVersion(),
        prompts: Object.entries(prompts).map(([promptKey, promptText]) => ({
          promptKey,
          promptText,
          updatedAt,
        })),
      });
    },
  );
}
