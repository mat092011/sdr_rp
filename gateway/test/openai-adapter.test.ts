import { expect, test } from 'bun:test';
import { OpenAiAdapter } from '../src/services/ai/adapters/openai.adapter.js';

test('OpenAI adapter normalizes GPT-5.6 chat requests and responses', async () => {
  const originalFetch = globalThis.fetch;
  let requestBody: Record<string, unknown> | undefined;
  globalThis.fetch = async (_input, init) => {
    requestBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return new Response(JSON.stringify({
      id: 'chatcmpl-test',
      object: 'chat.completion',
      created: 1,
      model: 'gpt-5.6-luna',
      choices: [{ index: 0, message: { role: 'assistant', content: 'hello' }, finish_reason: 'stop' }],
      usage: { prompt_tokens: 12, completion_tokens: 3, total_tokens: 15 },
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };

  try {
    const result = await new OpenAiAdapter().generateText!(
      { apiKey: 'test-key' },
      [{ role: 'user', content: 'Hi' }],
      { model: 'gpt-5.6-luna', temperature: 0.7, maxTokens: 300 },
    );
    expect(requestBody?.max_completion_tokens).toBe(300);
    expect('max_tokens' in (requestBody ?? {})).toBe(false);
    expect('temperature' in (requestBody ?? {})).toBe(false);
    expect(result).toEqual({
      content: 'hello', tokensIn: 12, tokensOut: 3, model: 'gpt-5.6-luna', provider: 'openai',
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('OpenAI adapter requests JSON output when expectJson is set', async () => {
  const originalFetch = globalThis.fetch;
  let requestBody: Record<string, unknown> | undefined;
  globalThis.fetch = async (_input, init) => {
    requestBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return new Response(JSON.stringify({
      id: 'chatcmpl-test',
      object: 'chat.completion',
      created: 1,
      model: 'gpt-5.6-luna',
      choices: [{ index: 0, message: { role: 'assistant', content: '{}' }, finish_reason: 'stop' }],
      usage: { prompt_tokens: 5, completion_tokens: 1, total_tokens: 6 },
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };

  try {
    // Distinct key: the adapter caches OpenAI clients (and their fetch) per apiKey.
    await new OpenAiAdapter().generateText!(
      { apiKey: 'test-key-json' },
      [{ role: 'user', content: 'Hi' }],
      { model: 'gpt-5.6-luna', maxTokens: 300, expectJson: true },
    );
    expect(requestBody?.response_format).toEqual({ type: 'json_object' });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('OpenAI adapter per-request maxRetries: 0 stops SDK retries on a 500', async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    return new Response(JSON.stringify({ error: { message: 'boom' } }), { status: 500 });
  };

  try {
    // Distinct key: the adapter caches OpenAI clients (and their fetch) per apiKey.
    await expect(
      new OpenAiAdapter().generateText!(
        { apiKey: 'test-key-noretry' },
        [{ role: 'user', content: 'Hi' }],
        { model: 'gpt-5.6-luna', maxTokens: 300, maxRetries: 0 },
      ),
    ).rejects.toMatchObject({ code: 'AI_PROVIDER_REQUEST_FAILED' });
    expect(calls).toBe(1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('OpenAI adapter per-request timeoutMs aborts a stalled request', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (_input, init) =>
    new Promise((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () =>
        reject(Object.assign(new Error('aborted'), { name: 'AbortError' })),
      );
    });

  try {
    const start = Date.now();
    await expect(
      new OpenAiAdapter().generateText!(
        { apiKey: 'test-key-timeout' },
        [{ role: 'user', content: 'Hi' }],
        { model: 'gpt-5.6-luna', maxTokens: 300, timeoutMs: 50, maxRetries: 0 },
      ),
    ).rejects.toMatchObject({ code: 'AI_PROVIDER_REQUEST_FAILED' });
    expect(Date.now() - start).toBeLessThan(2000);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('OpenAI adapter conditionally maps Realtime audio and reasoning options', async () => {
  const requestBodies: Record<string, unknown>[] = [];
  const fetchImpl: typeof fetch = async (_input, init) => {
    requestBodies.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
    return new Response(JSON.stringify({ value: 'ephemeral-secret', expires_at: 2_000_000_000 }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };
  const adapter = new OpenAiAdapter(fetchImpl);
  const base = {
    model: 'gpt-realtime-2.1-mini',
    instructions: 'Roleplay.',
    voice: 'marin',
    language: 'en',
    tools: [],
    ttlSeconds: 300,
    transcriptionModel: 'gpt-4o-mini-transcribe',
  };

  await adapter.createRealtimeSession!({ apiKey: 'test-key' }, base);
  await adapter.createRealtimeSession!({ apiKey: 'test-key' }, {
    ...base,
    turnDetection: { eagerness: 'high', idleTimeoutMs: 8000 },
    noiseReduction: 'near_field',
    reasoningEffort: 'low',
  });

  const omittedSession = requestBodies[0]?.session as Record<string, unknown>;
  const omittedInput = ((omittedSession.audio as Record<string, unknown>).input) as Record<string, unknown>;
  expect(omittedSession.reasoning).toBeUndefined();
  expect(omittedInput.noise_reduction).toBeUndefined();
  expect(omittedInput.turn_detection).toEqual({ type: 'semantic_vad', interrupt_response: true });

  const configuredSession = requestBodies[1]?.session as Record<string, unknown>;
  const configuredInput = ((configuredSession.audio as Record<string, unknown>).input) as Record<string, unknown>;
  expect(configuredSession.reasoning).toEqual({ effort: 'low' });
  expect(configuredInput.noise_reduction).toEqual({ type: 'near_field' });
  expect(configuredInput.turn_detection).toEqual({
    type: 'semantic_vad', interrupt_response: true, eagerness: 'high', idle_timeout_ms: 8000,
  });
});

// C7: `reasoning_effort` has to reach generateText and streamText — the two seams the Train turn
// runs through, and the two that never carried it. The negative cases are the load-bearing half:
// coach, research, emails, sequences and campaign chat share these seams and must keep sending a
// byte-identical body, which they do by simply not setting the option.

test('OpenAI adapter sends reasoning_effort on generateText only when asked', async () => {
  const originalFetch = globalThis.fetch;
  const bodies: Record<string, unknown>[] = [];
  globalThis.fetch = async (_input, init) => {
    bodies.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
    return new Response(JSON.stringify({
      id: 'chatcmpl-test', object: 'chat.completion', created: 1, model: 'gpt-5.6-luna',
      choices: [{ index: 0, message: { role: 'assistant', content: 'ok' }, finish_reason: 'stop' }],
      usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };

  try {
    const adapter = new OpenAiAdapter();
    const messages = [{ role: 'user' as const, content: 'Hi' }];

    await adapter.generateText!({ apiKey: 'k-c7-set' }, messages, { model: 'gpt-5.6-luna', reasoningEffort: 'none' });
    await adapter.generateText!({ apiKey: 'k-c7-unset' }, messages, { model: 'gpt-5.6-luna' });
    // A non-reasoning model must not receive the field even when a caller asks for it.
    await adapter.generateText!({ apiKey: 'k-c7-legacy' }, messages, { model: 'gpt-4o-mini', reasoningEffort: 'none' });

    expect(bodies[0]?.reasoning_effort).toBe('none');
    expect('reasoning_effort' in (bodies[1] ?? {})).toBe(false);
    expect('reasoning_effort' in (bodies[2] ?? {})).toBe(false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('OpenAI adapter sends reasoning_effort on the streaming Train path', async () => {
  const originalFetch = globalThis.fetch;
  const bodies: Record<string, unknown>[] = [];
  const sse =
    `data: ${JSON.stringify({ id: '1', object: 'chat.completion.chunk', created: 1, model: 'gpt-5.6-luna', choices: [{ index: 0, delta: { content: 'ok' }, finish_reason: null }] })}\n\n` +
    'data: [DONE]\n\n';
  globalThis.fetch = async (_input, init) => {
    bodies.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
    return new Response(sse, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
  };

  try {
    const adapter = new OpenAiAdapter();
    const messages = [{ role: 'user' as const, content: 'Hi' }];

    for await (const _ of adapter.streamText!({ apiKey: 'k-c7-stream-set' }, messages, { model: 'gpt-5.6-luna', reasoningEffort: 'low' })) { /* drain */ }
    for await (const _ of adapter.streamText!({ apiKey: 'k-c7-stream-unset' }, messages, { model: 'gpt-5.6-luna' })) { /* drain */ }

    expect(bodies[0]?.reasoning_effort).toBe('low');
    expect(bodies[0]?.stream).toBe(true);
    expect('reasoning_effort' in (bodies[1] ?? {})).toBe(false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

// M2: the Train turn's cached-prompt and reasoning spend has to reach usage_events, on both the
// non-stream route and — the one that actually serves production — the streaming route, where the
// counts arrive in a separate final payload rather than on the response body.
// The first test in this file already covers the other half: its usage object carries no details
// and its toEqual asserts the result gains no keys.

test('OpenAI adapter surfaces cached and reasoning token counts from generateText', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response(JSON.stringify({
      id: 'chatcmpl-test',
      object: 'chat.completion',
      created: 1,
      model: 'gpt-5.6-luna',
      choices: [{ index: 0, message: { role: 'assistant', content: 'hello' }, finish_reason: 'stop' }],
      usage: {
        prompt_tokens: 5000,
        completion_tokens: 40,
        total_tokens: 5040,
        prompt_tokens_details: { cached_tokens: 4608 },
        completion_tokens_details: { reasoning_tokens: 128 },
      },
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });

  try {
    const result = await new OpenAiAdapter().generateText!(
      { apiKey: 'test-key-usage-details' },
      [{ role: 'user', content: 'Hi' }],
      { model: 'gpt-5.6-luna', maxTokens: 300 },
    );
    expect(result.cachedTokensIn).toBe(4608);
    expect(result.reasoningTokens).toBe(128);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('OpenAI adapter carries the usage breakdown on the streamText done event', async () => {
  const originalFetch = globalThis.fetch;
  const chunk = (payload: Record<string, unknown>) =>
    `data: ${JSON.stringify({ id: '1', object: 'chat.completion.chunk', created: 1, model: 'gpt-5.6-luna', ...payload })}\n\n`;
  const sse =
    chunk({ choices: [{ index: 0, delta: { content: 'hello' }, finish_reason: null }] }) +
    chunk({
      choices: [],
      usage: {
        prompt_tokens: 5000,
        completion_tokens: 40,
        total_tokens: 5040,
        prompt_tokens_details: { cached_tokens: 4608 },
        completion_tokens_details: { reasoning_tokens: 128 },
      },
    }) +
    'data: [DONE]\n\n';

  globalThis.fetch = async () =>
    new Response(sse, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });

  try {
    const events = [];
    for await (const event of new OpenAiAdapter().streamText!(
      { apiKey: 'test-key-usage-stream' },
      [{ role: 'user', content: 'Hi' }],
      { model: 'gpt-5.6-luna', maxTokens: 300 },
    )) {
      events.push(event);
    }

    expect(events[0]).toEqual({ type: 'token', text: 'hello' });
    expect(events.at(-1)).toEqual({
      type: 'done',
      tokensIn: 5000,
      tokensOut: 40,
      cachedTokensIn: 4608,
      reasoningTokens: 128,
      model: 'gpt-5.6-luna',
      provider: 'openai',
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});
