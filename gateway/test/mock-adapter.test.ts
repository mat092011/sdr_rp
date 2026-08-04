import { describe, expect, it } from 'bun:test';
import { MockAdapter } from '../src/services/ai/adapters/mock.adapter.js';
import { validateSingle, validateSequence, firstNameOf } from '../src/services/output-validation.service.js';

/**
 * The fixture provider has one job: stand in for a model in the local loop.
 *
 * That only works if its output survives the same validators real output does —
 * a fixture that trips `missing_recipient_name` sends every local generation
 * down the repair-then-502 path, and the person debugging the history table
 * spends the afternoon on the adapter instead.
 */
const adapter = new MockAdapter();

const CONTEXT = [
  'Prospect: Dr. Maria van der Berg, VP Revenue Operations at Northwind',
  'Trigger/Signal: opened a second office in Berlin',
].join('\n');

const messages = (extra = '') => [
  { role: 'system' as const, content: 'You write cold emails.' },
  { role: 'user' as const, content: `${CONTEXT}\n${extra}` },
];

const options = { model: 'mock-1' };

describe('MockAdapter — single email', () => {
  it('passes the hard validators', async () => {
    const result = await adapter.generateText({}, messages(), options);
    const validation = validateSingle(
      { body: result.content },
      { recipientFirstName: firstNameOf('Dr. Maria van der Berg') },
    );
    expect(validation.valid).toBe(true);
  });

  it('greets with the parsed first name, not the honorific', async () => {
    const result = await adapter.generateText({}, messages(), options);
    expect(result.content).toContain('Hi Maria,');
  });

  it('reports the requested model and non-zero usage', async () => {
    const result = await adapter.generateText({}, messages(), options);
    expect(result.model).toBe('mock-1');
    expect(result.provider).toBe('mock');
    expect(result.tokensIn).toBeGreaterThan(0);
    expect(result.tokensOut).toBeGreaterThan(0);
  });
});

describe('MockAdapter — sequence', () => {
  it('returns the number of touches the prompt asked for', async () => {
    const result = await adapter.generateText({}, messages('Write a sequence of exactly 3 touches.'), {
      ...options,
      expectJson: true,
    });
    const parsed = JSON.parse(result.content) as { sequence: { email: number; subject: string; body: string }[] };
    expect(parsed.sequence).toHaveLength(3);
  });

  it('falls back to five touches when the prompt states no count', async () => {
    const result = await adapter.generateText({}, messages(), { ...options, expectJson: true });
    const parsed = JSON.parse(result.content) as { sequence: unknown[] };
    expect(parsed.sequence).toHaveLength(5);
  });

  it('passes the sequence validators', async () => {
    const result = await adapter.generateText({}, messages(), { ...options, expectJson: true });
    const parsed = JSON.parse(result.content) as {
      sequence: { email: number; subject: string; body: string }[];
    };
    const validation = validateSequence(
      parsed.sequence.map((email) => ({ position: email.email, subject: email.subject, body: email.body })),
      { recipientFirstName: 'Maria' },
      5,
    );
    expect(validation.valid).toBe(true);
  });
});
