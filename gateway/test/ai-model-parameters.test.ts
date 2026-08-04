import { expect, test } from 'bun:test';
import { bareModelId, compatibleTokenLimit, supportsTemperature, usesReasoningEffort } from '../src/services/ai/model-parameters.js';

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

test('bareModelId strips the OpenRouter vendor prefix and routing variant', () => {
  expect(bareModelId('gpt-4o-mini')).toBe('gpt-4o-mini');
  expect(bareModelId('openai/gpt-5.6-luna')).toBe('gpt-5.6-luna');
  expect(bareModelId('anthropic/claude-opus-4.5:floor')).toBe('claude-opus-4.5');
});

test('OpenRouter-prefixed ids get the same parameters as their bare form', () => {
  expect(supportsTemperature('openai/gpt-5.6-luna')).toBe(false);
  expect(compatibleTokenLimit('openai/gpt-5.6-luna', 300)).toEqual({ max_completion_tokens: 300 });
  expect(usesReasoningEffort('openai/gpt-5.6-luna')).toBe(true);
  expect(compatibleTokenLimit('openai/o3-mini:nitro', 1024)).toEqual({ max_completion_tokens: 1024 });
});

test('non-OpenAI OpenRouter models keep temperature and max_tokens', () => {
  expect(supportsTemperature('anthropic/claude-opus-4.5:floor')).toBe(true);
  expect(usesReasoningEffort('anthropic/claude-opus-4.5')).toBe(false);
  expect(compatibleTokenLimit('anthropic/claude-opus-4.5', 2048)).toEqual({ max_tokens: 2048 });
});
