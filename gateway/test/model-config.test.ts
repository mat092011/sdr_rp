import { beforeEach, expect, test } from 'bun:test';
import { config } from '../src/config.js';
import { invalidateModelConfig, resolveTextModel } from '../src/services/ai/model-config.js';
import type { TenantSettings } from '../src/types/index.js';

// The module caches for 60 s, so every case starts from a cold cache.
beforeEach(() => invalidateModelConfig());

test('an environment with no stored config runs the env model', async () => {
  const slot = await resolveTextModel(async () => null);
  expect(slot).toEqual({ model: config.AI_DEFAULT_TEXT_MODEL, source: 'env' });
});

test('settings without an aiModels block behave as unset', async () => {
  const settings: TenantSettings = { features: { usePlatformAiKey: true } };
  const slot = await resolveTextModel(async () => settings);
  expect(slot).toEqual({ model: config.AI_DEFAULT_TEXT_MODEL, source: 'env' });
});

test('a stored model wins and carries its routing', async () => {
  const settings: TenantSettings = {
    aiModels: { text: { model: 'anthropic/claude-opus-4.5', fallbacks: ['openai/gpt-5.6-luna'], sort: 'price' } },
  };
  const slot = await resolveTextModel(async () => settings);
  expect(slot).toEqual({
    model: 'anthropic/claude-opus-4.5',
    routing: { fallbacks: ['openai/gpt-5.6-luna'], sort: 'price' },
    source: 'db',
  });
});

test('routing without a model override still applies over the env model', async () => {
  const settings: TenantSettings = { aiModels: { text: { sort: 'throughput' } } };
  const slot = await resolveTextModel(async () => settings);
  expect(slot).toEqual({ model: config.AI_DEFAULT_TEXT_MODEL, routing: { sort: 'throughput' }, source: 'env' });
});

test('a failed lookup serves the env model instead of failing the generation', async () => {
  const slot = await resolveTextModel(async () => { throw new Error('connection refused'); });
  expect(slot).toEqual({ model: config.AI_DEFAULT_TEXT_MODEL, source: 'env' });
});

test('a failed lookup is not cached, so the next request picks the config back up', async () => {
  await resolveTextModel(async () => { throw new Error('connection refused'); });
  const slot = await resolveTextModel(async () => ({ aiModels: { text: { model: 'openai/gpt-5.6-luna' } } }));
  expect(slot.model).toBe('openai/gpt-5.6-luna');
});
