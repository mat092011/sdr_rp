import { expect, test } from 'bun:test';
import { trainModelMatchesEndpoint, trainTextProvider } from '../src/services/ai/ai-api.service.js';

// E13. On 2026-08-04 the shared `openai-compatible` endpoint was moved to OpenRouter to bake off models
// for email generation, and the live Train call simulator moved with it, because one setting selects the
// provider for the whole `text` capability. These cover the two rules that stop that recurring; the
// inheritance rule itself (an empty slot resolving the shared credential) reads three DB sources, so it
// is verified live per the item's acceptance criteria rather than here — gateway tests hit no database.

test('Train resolves its own credential slot when the text provider is Compatible', () => {
  // AI_TEXT_PROVIDER defaults to 'openai-compatible', which is what production runs.
  expect(trainTextProvider()).toBe('openai-compatible-train');
});

test('the model id must match the shape its endpoint accepts', () => {
  // OpenRouter wants <vendor>/<model>; a direct OpenAI endpoint rejects the prefix outright. The two
  // settings live apart — a credential row and AI_TRAIN_MODEL in env — so drift is a 400 on every turn.
  expect(trainModelMatchesEndpoint('https://openrouter.ai/api/v1', 'openai/gpt-5.6-luna')).toBe(true);
  expect(trainModelMatchesEndpoint('https://api.openai.com/v1', 'gpt-5.6-luna')).toBe(true);

  expect(trainModelMatchesEndpoint('https://api.openai.com/v1', 'openai/gpt-5.6-luna')).toBe(false);
  expect(trainModelMatchesEndpoint('https://openrouter.ai/api/v1', 'gpt-5.6-luna')).toBe(false);
});

test('an inherited slot carries no endpoint, and a bare model id is right for it', () => {
  // undefined baseUrl is not OpenRouter, so a bare id passes and a prefixed one is flagged. This is the
  // state a tenant is in before anyone pastes a Train key.
  expect(trainModelMatchesEndpoint(undefined, 'gpt-5.6-luna')).toBe(true);
  expect(trainModelMatchesEndpoint(undefined, 'openai/gpt-5.6-luna')).toBe(false);
});

test('a lookalike host is not treated as OpenRouter', () => {
  // Reuses isOpenRouter(), which suffix-matches on a dot-prefixed domain for exactly this reason.
  expect(trainModelMatchesEndpoint('https://openrouter.ai.evil.example/v1', 'gpt-5.6-luna')).toBe(true);
});
