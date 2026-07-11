import assert from 'node:assert/strict';
import test from 'node:test';
import { compatibleTokenLimit, supportsTemperature } from '../src/services/ai/model-parameters.js';

test('GPT-5.6 omits temperature and uses max_completion_tokens', () => {
  assert.equal(supportsTemperature('gpt-5.6-luna'), false);
  assert.deepEqual(compatibleTokenLimit('gpt-5.6-luna', 300), { max_completion_tokens: 300 });
});

test('legacy compatible models retain their expected parameters', () => {
  assert.equal(supportsTemperature('gpt-4o-mini'), true);
  assert.deepEqual(compatibleTokenLimit('gpt-4o-mini', 2048), { max_tokens: 2048 });
});

test('o-series compatible models use max_completion_tokens', () => {
  assert.deepEqual(compatibleTokenLimit('o3-mini', 1024), { max_completion_tokens: 1024 });
});
