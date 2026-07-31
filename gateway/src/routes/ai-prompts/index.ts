import type { FastifyInstance } from 'fastify';
import { ROLES } from '../../lib/roles.js';
import { requireRole } from '../../plugins/guards.js';
import { listAiPrompts } from '../../services/ai-prompts.service.js';
import { getPromptsVersion } from '../../services/global-prompts.js';

/**
 * Read-only. AI prompts live in the sdr_rp_prompts repo; the superadmin PUT was removed with the
 * ai_prompts table. Editing happens through a PR in that repo, gated by its contract tests.
 */
export async function aiPromptRoutes(fastify: FastifyInstance) {
  // GET /admin/ai-prompts — every prompt with its category and description (owner+)
  fastify.get(
    '/admin/ai-prompts',
    { preHandler: [requireRole(ROLES.OWNER)] },
    async (_request, reply) => {
      return reply.send({ promptsVersion: getPromptsVersion(), prompts: listAiPrompts() });
    },
  );
}
