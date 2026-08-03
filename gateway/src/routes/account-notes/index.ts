/**
 * What a team already knows about an account.
 *
 * Readable and writable by any member, unlike the reviewed registries: this is a
 * shared notebook, not a claim the product will make on the tenant's behalf. The
 * generation prompts treat it as internal context that must never be quoted back
 * or presented as research.
 */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  listAccountNotes,
  createAccountNote,
  deleteAccountNote,
} from '../../services/account-notes.service.js';

const listQuery = z.object({ company: z.string().max(300).optional() });
const createBody = z.object({
  company: z.string().min(1).max(300),
  kind: z.enum(['fact', 'reply', 'case']).default('fact'),
  note: z.string().min(1).max(2000),
});

export async function accountNoteRoutes(fastify: FastifyInstance) {
  fastify.get('/account-notes', async (request, reply) => {
    const { company } = listQuery.parse(request.query);
    return reply.send(await listAccountNotes(request.tenant.id, company));
  });

  fastify.post('/account-notes', async (request, reply) => {
    const body = createBody.parse(request.body);
    return reply.status(201).send(await createAccountNote(request.tenant.id, request.user.id, body));
  });

  fastify.delete('/account-notes/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    await deleteAccountNote(id, request.tenant.id);
    return reply.status(204).send();
  });
}
