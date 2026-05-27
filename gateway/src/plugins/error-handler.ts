import fp from 'fastify-plugin';
import type { FastifyInstance } from 'fastify';
import { ZodError } from 'zod';

export const errorHandler = fp(async (fastify: FastifyInstance) => {
  fastify.setErrorHandler((error, _request, reply) => {
    fastify.log.error(error);

    if (error instanceof ZodError) {
      const first = error.issues[0];
      return reply.status(400).send({
        error: {
          code: 'VALIDATION_ERROR',
          message: first?.message ?? 'Request validation failed',
          details: error.flatten().fieldErrors,
        },
      });
    }

    const err = error as Error & { code?: string; statusCode?: number };
    if (err.code && err.statusCode) {
      return reply.status(err.statusCode).send({
        error: {
          code: err.code,
          message: err.message,
        },
      });
    }

    // Fastify built-in errors (e.g. FST_ERR_NOT_FOUND)
    if (err.statusCode) {
      return reply.status(err.statusCode).send({
        error: {
          code: 'REQUEST_ERROR',
          message: err.message,
        },
      });
    }

    return reply.status(500).send({
      error: {
        code: 'INTERNAL_ERROR',
        message: err.message || 'An unexpected error occurred',
      },
    });
  });
});
