import { expect, test } from 'bun:test';
import { isOpenRouter, openRouterBodyExtras, readCost } from '../src/services/ai/openrouter.js';

test('isOpenRouter matches the real host and nothing that merely contains it', () => {
  expect(isOpenRouter('https://openrouter.ai/api/v1')).toBe(true);
  expect(isOpenRouter('https://gateway.openrouter.ai/api/v1')).toBe(true);
  expect(isOpenRouter('https://api.openai.com/v1')).toBe(false);
  // The reason for the dot-prefixed suffix check rather than a bare endsWith.
  expect(isOpenRouter('https://openrouter.ai.evil.example/v1')).toBe(false);
  expect(isOpenRouter(undefined)).toBe(false);
  expect(isOpenRouter('not a url')).toBe(false);
});

test('routing fields are emitted only for OpenRouter', () => {
  const routing = { fallbacks: ['anthropic/claude-opus-4.5'], sort: 'price' as const };
  expect(openRouterBodyExtras('https://openrouter.ai/api/v1', routing)).toEqual({
    models: ['anthropic/claude-opus-4.5'],
    provider: { sort: 'price' },
  });
  // The regression that matters: an Azure/vLLM/OpenAI endpoint must see a byte-identical body.
  expect(openRouterBodyExtras('https://api.openai.com/v1', routing)).toEqual({});
});

test('a slot with no routing adds nothing, even on OpenRouter', () => {
  expect(openRouterBodyExtras('https://openrouter.ai/api/v1', undefined)).toEqual({});
  expect(openRouterBodyExtras('https://openrouter.ai/api/v1', {})).toEqual({});
  expect(openRouterBodyExtras('https://openrouter.ai/api/v1', { fallbacks: [] })).toEqual({});
});

test('readCost takes a reported price and rejects everything else', () => {
  expect(readCost({ prompt_tokens: 10, completion_tokens: 5, cost: 0.00042 })).toBe(0.00042);
  expect(readCost({ cost: 0 })).toBe(0);
  // A plain OpenAI usage object carries no price — undefined, never 0, so the column stays NULL.
  expect(readCost({ prompt_tokens: 10, completion_tokens: 5 })).toBeUndefined();
  expect(readCost(undefined)).toBeUndefined();
  expect(readCost(null)).toBeUndefined();
  expect(readCost({ cost: '0.5' })).toBeUndefined();
  expect(readCost({ cost: Number.NaN })).toBeUndefined();
  expect(readCost({ cost: -1 })).toBeUndefined();
});
