import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { getMailboxStatus, saveMailbox, testMailbox, type MailboxInput } from '../../services/mailbox.service.js';

// Per-user sending mailbox (SMTP send + IMAP reply poll). Credentials are the
// user's own; the decrypted password never leaves the gateway — these routes
// return a redacted status only.
const bodySchema = z.object({
  fromEmail: z.string().email(),
  fromName: z.string().max(120).optional(),
  smtpHost: z.string().min(1),
  smtpPort: z.coerce.number().int().min(1).max(65535).default(465),
  smtpSecure: z.boolean().default(true),
  imapHost: z.string().min(1),
  imapPort: z.coerce.number().int().min(1).max(65535).default(993),
  authUser: z.string().min(1).optional(),
  password: z.string().min(1),
});

function toInput(b: z.infer<typeof bodySchema>): MailboxInput {
  return {
    fromEmail: b.fromEmail,
    fromName: b.fromName ?? null,
    smtpHost: b.smtpHost,
    smtpPort: b.smtpPort,
    smtpSecure: b.smtpSecure,
    imapHost: b.imapHost,
    imapPort: b.imapPort,
    authUser: b.authUser ?? b.fromEmail,
    password: b.password,
  };
}

export async function mailboxRoutes(fastify: FastifyInstance) {
  fastify.get('/mailbox', async (request, reply) => {
    return reply.send(await getMailboxStatus(request.user.id, request.tenant.id));
  });

  fastify.post('/mailbox/test', async (request, reply) => {
    const body = bodySchema.parse(request.body);
    return reply.send(await testMailbox(toInput(body)));
  });

  fastify.post('/mailbox', async (request, reply) => {
    const body = bodySchema.parse(request.body);
    const status = await saveMailbox(request.user.id, request.tenant.id, toInput(body));
    return reply.status(201).send(status);
  });
}
