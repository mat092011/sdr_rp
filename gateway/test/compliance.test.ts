import { expect, test } from 'bun:test';
import { buildUnsubToken, verifyUnsubToken, appendComplianceFooter } from '../src/services/compliance.service.js';

test('unsub token round-trips tenant + lead key', () => {
  const token = buildUnsubToken('tenant-1', 'email:alex@acme.com');
  expect(verifyUnsubToken(token)).toEqual({ tenantId: 'tenant-1', leadKey: 'email:alex@acme.com' });
});

test('a tampered token is rejected', () => {
  const token = buildUnsubToken('tenant-1', 'k');
  const [payload, sig] = token.split('.');
  expect(verifyUnsubToken(`${payload}x.${sig}`)).toBeNull(); // payload changed
  expect(verifyUnsubToken(`${payload}.${sig}x`)).toBeNull(); // sig changed
  expect(verifyUnsubToken('garbage')).toBeNull();
});

test('footer always carries a reply opt-out; adds link + address when given', () => {
  const withAll = appendComplianceFooter('Hi there.', { unsubUrl: 'https://api.example.com/u/tok', mailingAddress: '1 Main St, City' });
  expect(withAll).toContain('Hi there.');
  expect(withAll).toContain('Unsubscribe: https://api.example.com/u/tok');
  expect(withAll).toContain('Reply with "unsubscribe"');
  expect(withAll).toContain('1 Main St, City');

  const minimal = appendComplianceFooter('Hi.', { unsubUrl: null });
  expect(minimal).toContain('Reply with "unsubscribe"');
  expect(minimal).not.toContain('Unsubscribe: http');
});
