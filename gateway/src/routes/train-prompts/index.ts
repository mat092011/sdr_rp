import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { ROLES } from '../../lib/roles.js';
import { requireRole, requireSameTenant } from '../../plugins/guards.js';
import { createAppError } from '../../types/index.js';
import {
  PROMPT_KEYS,
  getGlobalPrompts,
  getTenantPromptOverrides,
  getTrainPrompts,
  upsertPrompt,
  deleteTenantPromptOverride,
} from '../../services/train-prompts.service.js';

const promptKeySchema = z.enum(PROMPT_KEYS);

const upsertBodySchema = z.object({
  promptText: z.string().min(1).max(10000),
});

export async function trainPromptRoutes(fastify: FastifyInstance) {
  // GET /train-prompts — resolved prompts for caller's tenant (globals merged with overrides)
  fastify.get('/train-prompts', async (request, reply) => {
    const prompts = await getTrainPrompts(request.tenant.id);
    return reply.send(prompts);
  });

  // GET /admin/train-prompts — global defaults (super-admin only)
  fastify.get(
    '/admin/train-prompts',
    { preHandler: [requireRole(ROLES.SUPERADMIN)] },
    async (_request, reply) => {
      const prompts = await getGlobalPrompts();
      return reply.send(prompts);
    },
  );

  // PUT /admin/train-prompts/:key — set global default (super-admin only)
  fastify.put(
    '/admin/train-prompts/:key',
    { preHandler: [requireRole(ROLES.SUPERADMIN)] },
    async (request, reply) => {
      const { key } = request.params as { key: string };
      const parsedKey = promptKeySchema.safeParse(key);
      if (!parsedKey.success) {
        throw createAppError('INVALID_PROMPT_KEY', `Unknown prompt key: ${key}. Valid keys: ${PROMPT_KEYS.join(', ')}`, 400);
      }
      const { promptText } = upsertBodySchema.parse(request.body);
      await upsertPrompt(null, parsedKey.data, promptText);
      return reply.send({ success: true });
    },
  );

  // GET /tenants/:id/train-prompts — tenant overrides only (super-admin or same-tenant owner)
  fastify.get(
    '/tenants/:id/train-prompts',
    { preHandler: [requireSameTenant(), requireRole(ROLES.OWNER)] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const overrides = await getTenantPromptOverrides(id);
      return reply.send(overrides);
    },
  );

  // PUT /tenants/:id/train-prompts/:key — set tenant override (super-admin or same-tenant owner)
  fastify.put(
    '/tenants/:id/train-prompts/:key',
    { preHandler: [requireSameTenant(), requireRole(ROLES.OWNER)] },
    async (request, reply) => {
      const { id, key } = request.params as { id: string; key: string };
      const parsedKey = promptKeySchema.safeParse(key);
      if (!parsedKey.success) {
        throw createAppError('INVALID_PROMPT_KEY', `Unknown prompt key: ${key}. Valid keys: ${PROMPT_KEYS.join(', ')}`, 400);
      }
      const { promptText } = upsertBodySchema.parse(request.body);
      await upsertPrompt(id, parsedKey.data, promptText);
      return reply.send({ success: true });
    },
  );

  // DELETE /tenants/:id/train-prompts/:key — remove override, revert to global
  fastify.delete(
    '/tenants/:id/train-prompts/:key',
    { preHandler: [requireSameTenant(), requireRole(ROLES.OWNER)] },
    async (request, reply) => {
      const { id, key } = request.params as { id: string; key: string };
      const parsedKey = promptKeySchema.safeParse(key);
      if (!parsedKey.success) {
        throw createAppError('INVALID_PROMPT_KEY', `Unknown prompt key: ${key}`, 400);
      }
      await deleteTenantPromptOverride(id, parsedKey.data);
      return reply.status(204).send();
    },
  );
}
