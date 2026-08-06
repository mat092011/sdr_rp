import { expect, test } from 'bun:test';
import { aiKeysBodySchema, normalizeAiKeysBody } from '../src/routes/tenants/index.js';
import { providerRequiresBaseUrl } from '../src/services/tenant.service.js';

// E8: a Cartesia key stored with a trailing space made every header value illegal, so the request never
// left the process and the TTS fallback hid a total outage as mere slowness.
//
// setTenantAiKeys() writes to Postgres, so the store→read round trip is a live check. What is testable
// here is the decision-shaped part: what the wire body means (same split as hd-channels.test.ts).

function parse(apiKey: string | null | undefined) {
  const body = aiKeysBodySchema.parse({ providers: [{ provider: 'cartesia', apiKey }] });
  return normalizeAiKeysBody(body).providers?.[0]?.apiKey;
}

test('trims a pasted key with trailing whitespace', () => {
  expect(parse('sk_car_realkeyvalue ')).toBe('sk_car_realkeyvalue');
  expect(parse('  sk_car_realkeyvalue\n')).toBe('sk_car_realkeyvalue');
});

test('a whitespace-only key leaves the stored credential untouched, never deletes it', () => {
  // The hazard the trim introduces: "   " trims to "", and "" used to mean delete. A fat-fingered
  // space must not destroy a working key — deleting is the modal's explicit Clear action (null).
  expect(parse('   ')).toBeUndefined();
  expect(parse('')).toBeUndefined();
});

test('null still deletes and undefined still means leave untouched', () => {
  expect(parse(null)).toBeNull();
  expect(parse(undefined)).toBeUndefined();
});

test('a clean key passes through unchanged', () => {
  expect(parse('sk_car_realkeyvalue')).toBe('sk_car_realkeyvalue');
});

// E13: Train's own credential slot rides the same wire body. It is a `openai-compatible` endpoint, so
// it must carry a base_url — the DB CHECK rejects the row otherwise.
test('the Train credential slot is accepted with its endpoint', () => {
  const body = aiKeysBodySchema.parse({
    providers: [{ provider: 'openai-compatible-train', apiKey: ' sk-train-key ', baseUrl: 'https://api.openai.com/v1' }],
  });
  const provider = normalizeAiKeysBody(body).providers?.[0];
  expect(provider?.provider).toBe('openai-compatible-train');
  expect(provider?.apiKey).toBe('sk-train-key');
  expect(provider?.baseUrl).toBe('https://api.openai.com/v1');
});

// The wire body carried the endpoint correctly all along — setTenantAiKeys then dropped it, because it
// named only the shared slot. The row went in with base_url NULL, migration 0018's CHECK rejected it,
// and the admin modal reported nothing but a generic error: the key never saved.
test('both Compatible slots store an endpoint, official and Train alike', () => {
  expect(providerRequiresBaseUrl('openai-compatible')).toBe(true);
  expect(providerRequiresBaseUrl('openai-compatible-train')).toBe(true);
  // The others must stay NULL — the same CHECK rejects a base_url on them.
  expect(providerRequiresBaseUrl('openai')).toBe(false);
  expect(providerRequiresBaseUrl('cartesia')).toBe(false);
  expect(providerRequiresBaseUrl('deepgram')).toBe(false);
});

// C6a: the Deepgram key rides the same wire body, and like Cartesia it carries no endpoint —
// AI_DEEPGRAM_BASE_URL / AI_DEEPGRAM_WS_URL own that, so rotating a key never restates it.
test('a Deepgram key is accepted and trimmed, with no endpoint', () => {
  const body = aiKeysBodySchema.parse({ providers: [{ provider: 'deepgram', apiKey: ' dg-key-value \n' }] });
  const provider = normalizeAiKeysBody(body).providers?.[0];
  expect(provider?.provider).toBe('deepgram');
  expect(provider?.apiKey).toBe('dg-key-value');
});

test('a blank Train endpoint clears it, which is how Train goes back to inheriting', () => {
  const body = aiKeysBodySchema.parse({ providers: [{ provider: 'openai-compatible-train', baseUrl: '' }] });
  expect(normalizeAiKeysBody(body).providers?.[0]?.baseUrl).toBeNull();
});

test('an unknown provider is still rejected', () => {
  expect(() => aiKeysBodySchema.parse({ providers: [{ provider: 'openai-compatible-coach' }] })).toThrow();
});

test('apolloKey is trimmed too, and blank still clears it', () => {
  const trimmed = normalizeAiKeysBody(aiKeysBodySchema.parse({ apolloKey: ' apollo-key-value ' }));
  expect(trimmed.apolloKey).toBe('apollo-key-value');
  // Apollo lives in a column, not a row: null means "store NULL", so blank clearing it is correct here.
  expect(normalizeAiKeysBody(aiKeysBodySchema.parse({ apolloKey: '   ' })).apolloKey).toBeNull();
});
