import { expect, test } from 'bun:test';
import { computeLeadKey } from '../src/services/lead-ledger.service.js';

test('prefers Apollo id over every other identity', () => {
  expect(
    computeLeadKey({
      apolloPersonId: '5f3a',
      linkedinUrl: 'https://linkedin.com/in/alex',
      fullName: 'Alex Kim',
      company: 'Acme',
    }),
  ).toBe('apollo:5f3a');
});

test('uses email (lowercased) when no Apollo id, above LinkedIn/name', () => {
  expect(
    computeLeadKey({ apolloPersonId: null, email: 'Alex@Acme.COM', linkedinUrl: 'https://linkedin.com/in/alex', fullName: 'Alex', company: 'Acme' }),
  ).toBe('email:alex@acme.com');
});

test('Apollo id still wins over email (stable import key)', () => {
  expect(
    computeLeadKey({ apolloPersonId: '5f3a', email: 'alex@acme.com', linkedinUrl: null, fullName: null, company: null }),
  ).toBe('apollo:5f3a');
});

test('falls back to a normalized LinkedIn URL when no Apollo id', () => {
  const key = computeLeadKey({
    apolloPersonId: null,
    linkedinUrl: 'HTTPS://www.LinkedIn.com/in/Alex-Kim/?utm=x#frag',
    fullName: 'Alex Kim',
    company: 'Acme',
  });
  expect(key).toBe('li:in/alex-kim');
});

test('normalizes LinkedIn URL variants to the same key', () => {
  const a = computeLeadKey({ apolloPersonId: null, linkedinUrl: 'https://linkedin.com/in/alex-kim', fullName: null, company: null });
  const b = computeLeadKey({ apolloPersonId: null, linkedinUrl: 'http://www.linkedin.com/in/alex-kim/', fullName: null, company: null });
  expect(a).toBe(b);
});

test('falls back to name+company, lowercased', () => {
  expect(
    computeLeadKey({ apolloPersonId: null, linkedinUrl: null, fullName: '  Alex Kim ', company: 'Acme ' }),
  ).toBe('nc:alex kim|acme');
});

test('blank/whitespace-only fields are treated as absent', () => {
  expect(
    computeLeadKey({ apolloPersonId: '   ', linkedinUrl: '', fullName: 'Alex Kim', company: 'Acme' }),
  ).toBe('nc:alex kim|acme');
});

test('throws when the lead has no usable identity', () => {
  expect(() => computeLeadKey({ apolloPersonId: null, linkedinUrl: null, fullName: 'Alex Kim', company: null })).toThrow(
    /no Apollo id/i,
  );
  expect(() => computeLeadKey({ apolloPersonId: null, linkedinUrl: null, fullName: null, company: null })).toThrow();
});
