import { expect, test } from 'bun:test';
import { readUsageDetails } from '../src/services/ai/usage-details.js';

// M2 depends on "not reported" and "reported zero" staying distinguishable all the way into
// usage_events.metadata, so every case below asserts key *presence*, not just the value.
//
// Both text adapters call this one helper. The openai-compatible adapter is exercised only here and
// not end-to-end: its client factory runs validateProviderBaseUrl(), which resolves the host over
// DNS, and gateway tests hit no network.

test('readUsageDetails reads the cached and reasoning breakdown', () => {
  expect(readUsageDetails({
    prompt_tokens: 5000,
    completion_tokens: 40,
    prompt_tokens_details: { cached_tokens: 4608 },
    completion_tokens_details: { reasoning_tokens: 128 },
  })).toEqual({ cachedTokensIn: 4608, reasoningTokens: 128 });
});

test('readUsageDetails keeps a reported zero, which is not the same as silence', () => {
  const reported = readUsageDetails({
    prompt_tokens_details: { cached_tokens: 0 },
    completion_tokens_details: { reasoning_tokens: 0 },
  });
  expect(reported).toEqual({ cachedTokensIn: 0, reasoningTokens: 0 });
  expect('cachedTokensIn' in reported).toBe(true);
  expect('reasoningTokens' in reported).toBe(true);
});

test('readUsageDetails emits no key when the provider reports nothing', () => {
  for (const usage of [
    { prompt_tokens: 12, completion_tokens: 3 },
    { prompt_tokens_details: null, completion_tokens_details: null },
    {},
    null,
    undefined,
  ]) {
    const result = readUsageDetails(usage);
    expect(result).toEqual({});
    expect('cachedTokensIn' in result).toBe(false);
    expect('reasoningTokens' in result).toBe(false);
  }
});

test('readUsageDetails rejects values that are not usable counts', () => {
  expect(readUsageDetails({
    prompt_tokens_details: { cached_tokens: '4608' },
    completion_tokens_details: { reasoning_tokens: -1 },
  })).toEqual({});
  expect(readUsageDetails({
    prompt_tokens_details: { cached_tokens: Number.NaN },
    completion_tokens_details: { reasoning_tokens: Number.POSITIVE_INFINITY },
  })).toEqual({});
});

test('readUsageDetails reports one half without the other', () => {
  expect(readUsageDetails({ prompt_tokens_details: { cached_tokens: 2048 } }))
    .toEqual({ cachedTokensIn: 2048 });
  expect(readUsageDetails({ completion_tokens_details: { reasoning_tokens: 64 } }))
    .toEqual({ reasoningTokens: 64 });
});
