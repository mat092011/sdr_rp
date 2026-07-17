import type { FastifyBaseLogger } from 'fastify';
import { AiProviderError } from '../../services/ai/contracts.js';
import type { AiProviderId, AiStreamEvent } from '../../services/ai/contracts.js';

// Train-turn resilience (Phase 2 E2): one automatic retry when the provider fast-fails with a
// 5xx before anything reached the client, and a TTFB budget on the streaming path. Scoped to the
// chat route on purpose — generateText/streamText are shared seams (coach, emails, sequences,
// campaign chat, research repair) that must keep their current behaviour.

interface ErrorCause {
  status?: number;
  name?: string;
}

function causeOf(error: unknown): ErrorCause {
  if (error instanceof AiProviderError) return (error.cause ?? {}) as ErrorCause;
  return {};
}

// The measured failure mode: provider 5xx surfaced before the first token (<900 ms). 4xx (bad
// request, auth, rate limit) and timeouts are not retried — retrying a slow provider doubles the
// wait, and a 4xx will fail identically.
export function isRetryableProviderFailure(error: unknown): boolean {
  if (!(error instanceof AiProviderError) || error.code !== 'AI_PROVIDER_REQUEST_FAILED') return false;
  const { status } = causeOf(error);
  return typeof status === 'number' && status >= 500 && status < 600;
}

// The OpenAI SDK surfaces its per-request timeout as APIConnectionTimeoutError (no HTTP status).
// The instance's .name stays "Error" — the class name is only on the constructor.
export function isProviderTimeout(error: unknown): boolean {
  if (!(error instanceof AiProviderError) || !error.cause || typeof error.cause !== 'object') return false;
  const cause = error.cause as { name?: string };
  return cause.name === 'APIConnectionTimeoutError' || error.cause.constructor?.name === 'APIConnectionTimeoutError';
}

export function timeoutError(provider: AiProviderId | undefined, budgetMs: number): AiProviderError {
  return new AiProviderError(
    'AI_PROVIDER_TIMEOUT',
    `The AI provider did not respond within ${budgetMs}ms.`,
    provider,
  );
}

interface RetryOptions {
  log: FastifyBaseLogger;
  provider: AiProviderId;
  budgetMs: number;
  onRetry?: () => void;
}

export async function generateWithRetry<T>(attempt: () => Promise<T>, opts: RetryOptions): Promise<T> {
  try {
    return await attempt();
  } catch (error) {
    if (isProviderTimeout(error)) throw timeoutError(opts.provider, opts.budgetMs);
    if (!isRetryableProviderFailure(error)) throw error;
    opts.log.warn({ provider: opts.provider, err: error }, 'chat turn: provider 5xx — retrying once');
    opts.onRetry?.();
    try {
      return await attempt();
    } catch (retryError) {
      if (isProviderTimeout(retryError)) throw timeoutError(opts.provider, opts.budgetMs);
      throw retryError;
    }
  }
}

interface StreamRetryOptions extends Omit<RetryOptions, 'budgetMs'> {
  ttfbBudgetMs: number;
  shouldAbort?: () => boolean;
}

// Pulls the first event under a TTFB budget, retrying once on a pre-first-token 5xx; after the
// first event, yields through verbatim — mid-stream failures are never retried (no mid-stream
// failover by design).
export async function* streamWithRetry(
  makeStream: () => AsyncGenerator<AiStreamEvent>,
  opts: StreamRetryOptions,
): AsyncGenerator<AiStreamEvent> {
  const maxAttempts = 2;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const stream = makeStream();
    let first: IteratorResult<AiStreamEvent>;
    try {
      first = await raceTtfb(stream, opts.ttfbBudgetMs, opts.provider);
    } catch (error) {
      if (
        attempt < maxAttempts &&
        isRetryableProviderFailure(error) &&
        !opts.shouldAbort?.()
      ) {
        opts.log.warn(
          { provider: opts.provider, err: error },
          'chat turn: provider 5xx before first token — retrying once',
        );
        opts.onRetry?.();
        continue;
      }
      if (isProviderTimeout(error)) throw timeoutError(opts.provider, opts.ttfbBudgetMs);
      throw error;
    }
    if (!first.done) yield first.value;
    yield* stream;
    return;
  }
}

async function raceTtfb(
  stream: AsyncGenerator<AiStreamEvent>,
  budgetMs: number,
  provider: AiProviderId,
): Promise<IteratorResult<AiStreamEvent>> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const budget = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(timeoutError(provider, budgetMs)), budgetMs);
  });
  try {
    return await Promise.race([stream.next(), budget]);
  } catch (error) {
    if (error instanceof AiProviderError && error.code === 'AI_PROVIDER_TIMEOUT') {
      // Best-effort close; the orphaned provider request stays bounded by the per-request timeout.
      void stream.return(undefined).catch(() => {});
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
