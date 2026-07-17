import { describe, expect, test } from 'bun:test';
import type { FastifyBaseLogger } from 'fastify';
import { AiProviderError } from '../src/services/ai/contracts.js';
import type { AiStreamEvent } from '../src/services/ai/contracts.js';
import {
  generateWithRetry,
  isProviderTimeout,
  isRetryableProviderFailure,
  streamWithRetry,
} from '../src/routes/ai/chat-resilience.js';

function stubLog() {
  const warns: unknown[] = [];
  const log = { warn: (...args: unknown[]) => warns.push(args) } as unknown as FastifyBaseLogger;
  return { log, warns };
}

function providerError(cause: unknown) {
  return new AiProviderError('AI_PROVIDER_REQUEST_FAILED', 'The request failed.', 'openai-compatible', cause);
}

const tokenEvent: AiStreamEvent = { type: 'token', text: 'Hi' };
const doneEvent: AiStreamEvent = {
  type: 'done', model: 'test-model', provider: 'openai-compatible', tokensIn: 1, tokensOut: 2,
};

async function collect(gen: AsyncGenerator<AiStreamEvent>): Promise<AiStreamEvent[]> {
  const events: AiStreamEvent[] = [];
  for await (const event of gen) events.push(event);
  return events;
}

describe('classifiers', () => {
  test('5xx provider failures are retryable, 4xx and unknown causes are not', () => {
    expect(isRetryableProviderFailure(providerError({ status: 502 }))).toBe(true);
    expect(isRetryableProviderFailure(providerError({ status: 500 }))).toBe(true);
    expect(isRetryableProviderFailure(providerError({ status: 429 }))).toBe(false);
    expect(isRetryableProviderFailure(providerError({ status: 400 }))).toBe(false);
    expect(isRetryableProviderFailure(providerError(undefined))).toBe(false);
    expect(isRetryableProviderFailure(new Error('plain'))).toBe(false);
  });

  test('SDK per-request timeouts are recognized and not retryable', () => {
    const timeout = providerError({ name: 'APIConnectionTimeoutError' });
    expect(isProviderTimeout(timeout)).toBe(true);
    expect(isRetryableProviderFailure(timeout)).toBe(false);
  });
});

describe('generateWithRetry', () => {
  test('retries once on a 5xx and succeeds', async () => {
    const { log, warns } = stubLog();
    let attempts = 0;
    let retries = 0;
    const result = await generateWithRetry(
      async () => {
        attempts += 1;
        if (attempts === 1) throw providerError({ status: 502 });
        return 'ok';
      },
      { log, provider: 'openai-compatible', budgetMs: 30_000, onRetry: () => { retries += 1; } },
    );
    expect(result).toBe('ok');
    expect(attempts).toBe(2);
    expect(retries).toBe(1);
    expect(warns.length).toBe(1);
  });

  test('gives up after the second 5xx', async () => {
    const { log } = stubLog();
    let attempts = 0;
    await expect(
      generateWithRetry(
        async () => {
          attempts += 1;
          throw providerError({ status: 502 });
        },
        { log, provider: 'openai-compatible', budgetMs: 30_000 },
      ),
    ).rejects.toMatchObject({ code: 'AI_PROVIDER_REQUEST_FAILED' });
    expect(attempts).toBe(2);
  });

  test('maps an SDK timeout to AI_PROVIDER_TIMEOUT without retrying', async () => {
    const { log } = stubLog();
    let attempts = 0;
    await expect(
      generateWithRetry(
        async () => {
          attempts += 1;
          throw providerError({ name: 'APIConnectionTimeoutError' });
        },
        { log, provider: 'openai-compatible', budgetMs: 30_000 },
      ),
    ).rejects.toMatchObject({ code: 'AI_PROVIDER_TIMEOUT' });
    expect(attempts).toBe(1);
  });

  test('does not retry non-retryable failures', async () => {
    const { log } = stubLog();
    let attempts = 0;
    await expect(
      generateWithRetry(
        async () => {
          attempts += 1;
          throw providerError({ status: 401 });
        },
        { log, provider: 'openai-compatible', budgetMs: 30_000 },
      ),
    ).rejects.toMatchObject({ code: 'AI_PROVIDER_REQUEST_FAILED' });
    expect(attempts).toBe(1);
  });
});

describe('streamWithRetry', () => {
  const baseOpts = (log: FastifyBaseLogger, onRetry?: () => void) => ({
    log,
    provider: 'openai-compatible' as const,
    ttfbBudgetMs: 5000,
    onRetry,
  });

  test('retries once when the first pull throws a 5xx, then streams the second attempt', async () => {
    const { log, warns } = stubLog();
    let streams = 0;
    let retries = 0;
    const events = await collect(
      streamWithRetry(
        // eslint-disable-next-line @typescript-eslint/require-await
        async function* () {
          streams += 1;
          if (streams === 1) throw providerError({ status: 502 });
          yield tokenEvent;
          yield doneEvent;
        },
        { ...baseOpts(log, () => { retries += 1; }) },
      ),
    );
    expect(events).toEqual([tokenEvent, doneEvent]);
    expect(streams).toBe(2);
    expect(retries).toBe(1);
    expect(warns.length).toBe(1);
  });

  test('gives up after two consecutive 5xx failures', async () => {
    const { log } = stubLog();
    let streams = 0;
    await expect(
      collect(
        streamWithRetry(
          // eslint-disable-next-line @typescript-eslint/require-await
          async function* () {
            streams += 1;
            throw providerError({ status: 502 });
            yield tokenEvent; // unreachable — makes this a generator
          },
          baseOpts(log),
        ),
      ),
    ).rejects.toMatchObject({ code: 'AI_PROVIDER_REQUEST_FAILED' });
    expect(streams).toBe(2);
  });

  test('fails with AI_PROVIDER_TIMEOUT when the first token exceeds the TTFB budget, without retrying', async () => {
    const { log } = stubLog();
    let streams = 0;
    let retries = 0;
    await expect(
      collect(
        streamWithRetry(
          async function* () {
            streams += 1;
            await new Promise((resolve) => setTimeout(resolve, 60));
            yield tokenEvent;
          },
          { ...baseOpts(log, () => { retries += 1; }), ttfbBudgetMs: 20 },
        ),
      ),
    ).rejects.toMatchObject({ code: 'AI_PROVIDER_TIMEOUT' });
    expect(streams).toBe(1);
    expect(retries).toBe(0);
  });

  test('never retries after the first event was yielded', async () => {
    const { log } = stubLog();
    let streams = 0;
    let retries = 0;
    const received: AiStreamEvent[] = [];
    await expect(
      (async () => {
        for await (const event of streamWithRetry(
          // eslint-disable-next-line @typescript-eslint/require-await
          async function* () {
            streams += 1;
            yield tokenEvent;
            throw providerError({ status: 502 });
          },
          baseOpts(log, () => { retries += 1; }),
        )) {
          received.push(event);
        }
      })(),
    ).rejects.toMatchObject({ code: 'AI_PROVIDER_REQUEST_FAILED' });
    expect(received).toEqual([tokenEvent]);
    expect(streams).toBe(1);
    expect(retries).toBe(0);
  });

  test('maps a pre-first-token SDK timeout to AI_PROVIDER_TIMEOUT', async () => {
    const { log } = stubLog();
    await expect(
      collect(
        streamWithRetry(
          // eslint-disable-next-line @typescript-eslint/require-await
          async function* () {
            throw providerError({ name: 'APIConnectionTimeoutError' });
            yield tokenEvent; // unreachable — makes this a generator
          },
          baseOpts(log),
        ),
      ),
    ).rejects.toMatchObject({ code: 'AI_PROVIDER_TIMEOUT' });
  });

  test('suppresses the retry when the client is gone', async () => {
    const { log } = stubLog();
    let streams = 0;
    await expect(
      collect(
        streamWithRetry(
          // eslint-disable-next-line @typescript-eslint/require-await
          async function* () {
            streams += 1;
            throw providerError({ status: 502 });
            yield tokenEvent; // unreachable — makes this a generator
          },
          { ...baseOpts(log), shouldAbort: () => true },
        ),
      ),
    ).rejects.toMatchObject({ code: 'AI_PROVIDER_REQUEST_FAILED' });
    expect(streams).toBe(1);
  });
});
