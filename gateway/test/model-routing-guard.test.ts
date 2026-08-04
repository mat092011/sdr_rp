import { expect, test } from 'bun:test';
import { routingMismatch } from '../src/routes/tenants/index.js';

// A model id and AI_TEXT_PROVIDER are only meaningful together, and the admin choosing the model
// cannot see the provider. Setting `deepseek/deepseek-v4-flash-0731` on a gateway running
// AI_TEXT_PROVIDER=openai posted the whole string to api.openai.com, which answered 404
// model_not_found — not a 401, so it surfaced as the generic "The OpenAI request failed." and every
// generation 502'd until someone read the database. These pin the check that now rejects it on save.

test('a vendor-prefixed id is rejected when the provider cannot resolve one', () => {
  const problem = routingMismatch('deepseek/deepseek-v4-flash-0731', 'openai');
  expect(problem).toContain('vendor-prefixed');
  // The message has to name both halves and the way out, or it just moves the confusion.
  expect(problem).toContain('deepseek/deepseek-v4-flash-0731');
  expect(problem).toContain('AI_TEXT_PROVIDER');
  expect(problem).toContain('openai-compatible');
});

test('a vendor-prefixed id is fine on an OpenAI-compatible endpoint', () => {
  expect(routingMismatch('deepseek/deepseek-v4-flash-0731', 'openai-compatible')).toBeNull();
  expect(routingMismatch('anthropic/claude-opus-4.5:floor', 'openai-compatible')).toBeNull();
});

test('a bare id is accepted on every provider', () => {
  expect(routingMismatch('gpt-5.6-luna', 'openai')).toBeNull();
  expect(routingMismatch('gpt-5.6-luna', 'openai-compatible')).toBeNull();
  expect(routingMismatch('', 'openai')).toBeNull();
});

test('the mock provider is held to the same rule', () => {
  // mock answers from a fixture, so a vendor-prefixed id is meaningless there too — and letting it
  // through would mean the local loop accepts a config production rejects.
  expect(routingMismatch('deepseek/deepseek-v4-flash-0731', 'mock')).not.toBeNull();
});
