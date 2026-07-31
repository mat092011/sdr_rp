import type { FastifyInstance } from 'fastify';
import { ROLES } from '../../lib/roles.js';
import { requireRole } from '../../plugins/guards.js';
import { listAiPrompts } from '../../services/ai-prompts.service.js';
import { getPromptsVersion } from '../../services/global-prompts.js';
import { promptUsage, unsuppliedPlaceholders } from '../../services/prompt-registry.js';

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
      // Runtime usage rides along so a reader cannot take a prompt for live when no route reads it
      // — the failure that sent a whole investigation into the wrong layer. Placeholders in the
      // text that no call site supplies are flagged too: interpolate() renders them empty, which
      // silently deletes whatever section depended on them.
      const prompts = listAiPrompts().map((prompt) => {
        const usage = promptUsage(prompt.promptKey);
        return {
          ...prompt,
          usage: {
            routes: usage?.routes ?? [],
            placeholders: usage?.placeholders ?? [],
            note: usage?.note,
            unsuppliedPlaceholders: unsuppliedPlaceholders(prompt.promptKey, prompt.promptText ?? ''),
          },
        };
      });
      return reply.send({ promptsVersion: getPromptsVersion(), prompts });
    },
  );
}
