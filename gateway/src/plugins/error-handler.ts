import fp from 'fastify-plugin';
import type { FastifyInstance } from 'fastify';
import { ZodError } from 'zod';
import { config } from '../config.js';
import { AiProviderError } from '../services/ai/contracts.js';
import { AI_RETRY_AFTER_SECONDS } from '../lib/constants.js';

// In prod, never leak raw 5xx text (Postgres/Supabase messages carry column
// names, constraints, sometimes values). The `code` is always preserved.
function safeServerMessage(message: string): string {
  return config.NODE_ENV === 'production' ? 'Internal error' : message || 'An unexpected error occurred';
}

export const errorHandler = fp(async (fastify: FastifyInstance) => {
  fastify.setErrorHandler((error, _request, reply) => {
    if (error instanceof AiProviderError) {
      // E8: pino's error serializer walks `cause` chains, and an SDK's cause can be the runtime error
      // that quotes a malformed API key. An AiProviderError's own message is a constant at every
      // construction site and the adapter already logged the scrubbed detail one frame earlier, so
      // dropping the cause here costs no diagnostic.
      fastify.log.error({ code: error.code, provider: error.provider, message: error.message }, 'AI provider error');
    } else {
      fastify.log.error(error);
    }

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

    if (error instanceof AiProviderError) {
      const statusCode =
        error.code === 'AI_PROVIDER_TIMEOUT' ? 504
        : error.code === 'AI_PROVIDER_REQUEST_FAILED' || error.code === 'AI_PROVIDER_AUTH_FAILED' ? 502
        : 409;
      // Transient failures get a retry hint; AUTH_FAILED is permanent until the key is fixed.
      const transient = error.code === 'AI_PROVIDER_TIMEOUT' || error.code === 'AI_PROVIDER_REQUEST_FAILED';
      return reply.status(statusCode).send({
        error: {
          code: error.code,
          message: error.message,
          ...(transient ? { retryAfter: AI_RETRY_AFTER_SECONDS } : {}),
        },
      });
    }

    const err = error as Error & { code?: string; statusCode?: number };
    if (err.code && err.statusCode) {
      return reply.status(err.statusCode).send({
        error: {
          code: err.code,
          // Sanitize 5xx (covers createAppError('DB_ERROR', …, 500)); 4xx keep their message.
          message: err.statusCode >= 500 ? safeServerMessage(err.message) : err.message,
        },
      });
    }

    // Fastify built-in errors (e.g. FST_ERR_NOT_FOUND)
    if (err.statusCode) {
      return reply.status(err.statusCode).send({
        error: {
          code: 'REQUEST_ERROR',
          message: err.statusCode >= 500 ? safeServerMessage(err.message) : err.message,
        },
      });
    }

    return reply.status(500).send({
      error: {
        code: 'INTERNAL_ERROR',
        message: safeServerMessage(err.message),
      },
    });
  });
});
