import { expect, test } from 'bun:test';
import { compatibleTokenLimit, supportsTemperature } from '../src/services/ai/model-parameters.js';

test('GPT-5.6 omits temperature and uses max_completion_tokens', () => {
  expect(supportsTemperature('gpt-5.6-luna')).toBe(false);
  expect(compatibleTokenLimit('gpt-5.6-luna', 300)).toEqual({ max_completion_tokens: 300 });
});

test('legacy compatible models retain their expected parameters', () => {
  expect(supportsTemperature('gpt-4o-mini')).toBe(true);
  expect(compatibleTokenLimit('gpt-4o-mini', 2048)).toEqual({ max_tokens: 2048 });
});

test('o-series compatible models use max_completion_tokens', () => {
  expect(compatibleTokenLimit('o3-mini', 1024)).toEqual({ max_completion_tokens: 1024 });
});
