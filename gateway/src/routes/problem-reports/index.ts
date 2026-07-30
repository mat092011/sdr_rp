import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { createAppError } from '../../types/index.js';
import { requireRole } from '../../plugins/guards.js';
import { ROLES } from '../../lib/roles.js';
import {
  createProblemReport,
  attachScreenshot,
  listProblemReports,
  deleteProblemReport,
} from '../../services/problem-reports.service.js';
import {
  openScreenshot,
  screenshotContentType,
  verifyScreenshotUrl,
} from '../../services/storage.service.js';

const MAX_SCREENSHOT_BYTES = 5 * 1024 * 1024; // 5 MB

const categorySchema = z.enum(['technical', 'ai_behavior', 'visual', 'language']);
const descriptionSchema = z.string().trim().min(1).max(2000);

const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export async function problemReportsRoutes(fastify: FastifyInstance) {
  // Submit a report — any authenticated user. Multipart: text fields + optional
  // screenshot file. Per-IP rate limited to deter abuse / accidental floods.
  fastify.post(
    '/problem-reports',
    { config: { rateLimit: { max: 10, timeWindow: '10 minutes' } } },
    async (request, reply) => {
      const { tenant, user } = request;

      const fields: Record<string, string> = {};
      let screenshot: { buffer: Buffer; contentType: string } | null = null;

      for await (const part of request.parts()) {
        if (part.type === 'file') {
          if (part.fieldname !== 'screenshot') {
            part.file.resume(); // drain unknown file parts
            continue;
          }
          if (!part.mimetype.startsWith('image/')) {
            throw createAppError('INVALID_FILE', 'Screenshot must be an image', 400);
          }
          const chunks: Buffer[] = [];
          let size = 0;
          for await (const chunk of part.file) {
            size += (chunk as Buffer).length;
            if (size > MAX_SCREENSHOT_BYTES) {
              throw createAppError('FILE_TOO_LARGE', 'Screenshot exceeds 5 MB', 400);
            }
            chunks.push(chunk as Buffer);
          }
          screenshot = { buffer: Buffer.concat(chunks), contentType: part.mimetype };
        } else {
          fields[part.fieldname] = String(part.value);
        }
      }

      const category = categorySchema.parse(fields.category);
      const description = descriptionSchema.parse(fields.description);
      const pageUrl = fields.pageUrl ? String(fields.pageUrl).slice(0, 500) : null;
      let metadata: Record<string, unknown> | null = null;
      if (fields.metadata) {
        try {
          metadata = JSON.parse(fields.metadata) as Record<string, unknown>;
        } catch {
          metadata = null;
        }
      }

      const { id } = await createProblemReport({
        tenantId: tenant.id,
        userId: user.id,
        category,
        description,
        pageUrl,
        metadata,
      });

      if (screenshot) {
        await attachScreenshot(tenant.id, id, screenshot.buffer, screenshot.contentType);
      }

      return reply.status(201).send({ id });
    },
  );

  // List all reports — super-admin only.
  fastify.get(
    '/problem-reports',
    { preHandler: [requireRole(ROLES.SUPERADMIN)] },
    async (request, reply) => {
      const { page, limit } = listQuerySchema.parse(request.query);
      const result = await listProblemReports({ page, limit });
      return reply.send(result);
    },
  );

  // Serve a screenshot from local storage. Deliberately outside the JWT hook
  // (see auth.plugin.ts): the admin UI renders these with <img src>, which
  // cannot send an Authorization header. Access is proven by the HMAC
  // signature instead — the same model as the Supabase signed URLs it replaces.
  fastify.get('/problem-reports/screenshot', async (request, reply) => {
    const query = request.query as { path?: string; exp?: string; sig?: string };
    if (!query.path || !query.exp || !query.sig) {
      throw createAppError('VALIDATION', 'Missing signature parameters', 400);
    }

    if (!verifyScreenshotUrl(query.path, query.exp, query.sig)) {
      throw createAppError('FORBIDDEN', 'Invalid or expired screenshot link', 403);
    }

    let stream;
    try {
      stream = openScreenshot(query.path);
    } catch {
      throw createAppError('NOT_FOUND', 'Screenshot not found', 404);
    }

    return reply
      .header('Content-Type', screenshotContentType(query.path))
      .header('Cache-Control', 'private, max-age=3600')
      .send(stream);
  });

  // Delete a report (and its screenshot) — super-admin only.
  fastify.delete(
    '/problem-reports/:id',
    { preHandler: [requireRole(ROLES.SUPERADMIN)] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      await deleteProblemReport(id);
      return reply.status(204).send();
    },
  );
}
