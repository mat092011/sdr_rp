import { expect, test } from 'bun:test';
import { redactSecrets } from '../src/lib/redact.js';

// E8: a Cartesia credential stored with a trailing space made every request throw before it left the
// process, and the runtime quoted the whole key back in the error message, which was logged at level 50.

test('scrubs the production incident message — the key must not survive', () => {
  const message = "Header 'X-API-Key' has invalid value: 'sk_car_1a2b3c4d5e6f7g8h9i0j '";
  const result = redactSecrets(message, 'sk_car_1a2b3c4d5e6f7g8h9i0j ');

  expect(result).not.toContain('sk_car_');
  expect(result).toContain('[REDACTED]');
  // The diagnostic is what made the incident findable — keep the shape, drop the value.
  expect(result).toContain("Header 'X-API-Key' has invalid value");
});

test('scrubs the incident message even with no secret in scope', () => {
  const message = "Header 'X-API-Key' has invalid value: 'sk_car_1a2b3c4d5e6f7g8h9i0j '";
  expect(redactSecrets(message)).not.toContain('sk_car_');
});

test('redacts a secret no pattern would recognise, by exact value', () => {
  // A bare UUID matches none of the shape patterns; this is why the exact-value pass exists and why a
  // future provider with an unknown key format is still covered.
  const key = '3b4c1f2e-9a8d-4c7b-8e5f-1d2a3b4c5d6e';
  const result = redactSecrets(`upstream rejected credential ${key} for tenant`, key);

  expect(result).not.toContain(key);
  expect(result).toBe('upstream rejected credential [REDACTED] for tenant');
});

test('redacts a bearer token inside a free-form body', () => {
  const body = '{"error":"invalid auth","header":"Bearer sk-proj-AbCdEf0123456789"}';
  const result = redactSecrets(body);

  expect(result).not.toContain('sk-proj-AbCdEf0123456789');
  expect(result).toContain('[REDACTED]');
});

test('leaves model ids, voice ids and ordinary text alone', () => {
  const text = 'cartesia sonic-3.5 / gpt-4o-mini-tts-2025-12-15 voice 694f9389-aac1-45b6-b726-9d9369183238 ok';
  expect(redactSecrets(text, 'sk_car_realkeyvalue')).toBe(text);
});

test('an empty or too-short secret does not corrupt the text', () => {
  const text = 'nothing secret here';
  expect(redactSecrets(text, '')).toBe(text);
  expect(redactSecrets(text, 'short')).toBe(text);
  expect(redactSecrets(text, undefined)).toBe(text);
});
