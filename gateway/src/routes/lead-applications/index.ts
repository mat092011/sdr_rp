/**
 * Inbound client applications from the public marketing pages.
 *
 * Pricing is negotiated on a call, so the pricing page collects an application
 * instead of selling a plan. The POST is the only unauthenticated write in the
 * app — a visitor filling it in has no account by definition — and is exempted
 * by method, not by path, in auth.plugin.ts, so reading the leads stays behind
 * the super-admin guard on the very same URL.
 */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { createAppError } from '../../types/index.js';
import { requireRole } from '../../plugins/guards.js';
import { ROLES } from '../../lib/roles.js';
import { logger } from '../../lib/logger.js';
import { sendLeadApplicationEmail } from '../../services/email.service.js';
import {
  createLeadApplication,
  listLeadApplications,
  updateLeadApplicationStatus,
} from '../../services/lead-applications.service.js';

// Mirrors the CHECK constraints in db/migrations/0020_lead_applications.sql.
const applySchema = z.object({
  fullName: z.string().trim().min(1).max(200),
  email: z.string().trim().email().max(320),
  company: z.string().trim().min(1).max(200),
  teamSize: z.enum(['1-10', '11-50', '51-200', '200+']),
  phone: z.string().trim().max(40).optional(),
  message: z.string().trim().min(10).max(2000),
  locale: z.enum(['en', 'de', 'ru', 'uk']).optional(),
  pageUrl: z.string().trim().max(500).optional(),
});

const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const statusSchema = z.object({
  status: z.enum(['new', 'contacted', 'qualified', 'won', 'lost']),
});

export async function leadApplicationRoutes(fastify: FastifyInstance) {
  // Public. Rate limited per IP: the form is reachable by anyone, and five
  // genuine applications an hour from one address is already generous.
  fastify.post(
    '/lead-applications',
    { config: { rateLimit: { max: 5, timeWindow: '1 hour' } } },
    async (request, reply) => {
      const body = applySchema.parse(request.body);

      const lead = await createLeadApplication({
        fullName: body.fullName,
        email: body.email,
        company: body.company,
        teamSize: body.teamSize,
        phone: body.phone || null,
        message: body.message,
        locale: body.locale ?? null,
        pageUrl: body.pageUrl || null,
        sourceIp: request.ip ?? null,
      });

      // The row is already committed. A mail failure costs a notification, not
      // the lead, so it is logged and swallowed rather than surfaced to a visitor
      // who did nothing wrong.
      try {
        await sendLeadApplicationEmail(lead);
      } catch (error) {
        logger.error(
          { leadId: lead.id, error: (error as Error).message },
          'lead application stored but notification failed',
        );
      }

      return reply.status(201).send({ id: lead.id });
    },
  );

  fastify.get(
    '/lead-applications',
    { preHandler: [requireRole(ROLES.SUPERADMIN)] },
    async (request, reply) => {
      const { page, limit } = listQuerySchema.parse(request.query);
      return reply.send(await listLeadApplications({ page, limit }));
    },
  );

  fastify.patch(
    '/lead-applications/:id',
    { preHandler: [requireRole(ROLES.SUPERADMIN)] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const { status } = statusSchema.parse(request.body);
      const updated = await updateLeadApplicationStatus(id, status);
      if (!updated) throw createAppError('NOT_FOUND', 'Application not found', 404);
      return reply.send(updated);
    },
  );
}
