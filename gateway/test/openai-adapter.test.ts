import assert from 'node:assert/strict';
import test from 'node:test';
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
    assert.equal(requestBody?.max_completion_tokens, 300);
    assert.equal('max_tokens' in (requestBody ?? {}), false);
    assert.equal('temperature' in (requestBody ?? {}), false);
    assert.deepEqual(result, {
      content: 'hello', tokensIn: 12, tokensOut: 3, model: 'gpt-5.6-luna', provider: 'openai',
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});
