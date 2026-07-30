import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { ROLES } from '../../lib/roles.js';
import { requireRole } from '../../plugins/guards.js';
import { createAppError } from '../../types/index.js';
import {
  AI_PROMPT_KEYS,
  listAiPrompts,
  updateAiPrompt,
} from '../../services/ai-prompts.service.js';
import { MAX_AI_PROMPT, promptTextSchema } from '../../lib/prompt-validation.js';
import { promptUsage, unsuppliedPlaceholders } from '../../services/prompt-registry.js';

const promptKeySchema = z.enum(AI_PROMPT_KEYS);

const upsertBodySchema = z.object({
  promptText: promptTextSchema(MAX_AI_PROMPT),
});

export async function aiPromptRoutes(fastify: FastifyInstance) {
  // GET /admin/ai-prompts — list every global ai_prompts row (owner+ read, superadmin writes)
  fastify.get(
    '/admin/ai-prompts',
    { preHandler: [requireRole(ROLES.OWNER)] },
    async (_request, reply) => {
      const prompts = await listAiPrompts();
      // Attach runtime usage so the editor cannot present a field as live when no
      // route reads it — the failure that sent a whole investigation into the
      // wrong layer. Placeholders present in the text but supplied by nobody are
      // flagged too: interpolate() renders them empty, silently deleting whatever
      // section depended on them.
      return reply.send(
        prompts.map((prompt) => {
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
        }),
      );
    },
  );

  // PUT /admin/ai-prompts/:key — update prompt text (super-admin only)
  fastify.put(
    '/admin/ai-prompts/:key',
    { preHandler: [requireRole(ROLES.SUPERADMIN)] },
    async (request, reply) => {
      const { key } = request.params as { key: string };
      const parsedKey = promptKeySchema.safeParse(key);
      if (!parsedKey.success) {
        throw createAppError(
          'INVALID_PROMPT_KEY',
          `Unknown prompt key: ${key}. Valid keys: ${AI_PROMPT_KEYS.join(', ')}`,
          400,
        );
      }
      const { promptText } = upsertBodySchema.parse(request.body);
      await updateAiPrompt(parsedKey.data, promptText);
      return reply.send({ success: true });
    },
  );
}
