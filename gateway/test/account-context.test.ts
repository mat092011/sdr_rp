import { describe, expect, it } from 'bun:test';
import { companyKey, accountNotesToLines, type AccountNote } from '../src/services/account-notes.service.js';
import { accountActivityToLines } from '../src/services/account-activity.service.js';

/**
 * Account history, which is how "the third draft for this company this week"
 * gets answered from our own writes rather than from a CRM.
 *
 * `companyKey` is the join: it is written into message_briefs at generation
 * time and matched against at read time, so a change in how it normalises
 * silently detaches a tenant's history from the account it belongs to.
 */

function note(over: Partial<AccountNote> = {}): AccountNote {
  return {
    id: 'n1',
    tenantId: 't1',
    company: 'Globex',
    companyKey: 'globex',
    kind: 'fact',
    note: 'They run a quarterly planning cycle.',
    createdBy: null,
    createdAt: '2026-08-01T00:00:00.000Z',
    ...over,
  } as AccountNote;
}

describe('companyKey', () => {
  it('collapses the ways one company gets typed', () => {
    const forms = ['Acme, Inc.', 'acme inc', 'ACME  Inc', 'Acme Corporation', 'Acme Ltd'];
    for (const form of forms) expect(companyKey(form)).toBe('acme');
  });

  it('keeps distinct companies distinct', () => {
    expect(companyKey('Acme')).not.toBe(companyKey('Acme Health'));
  });

  it('survives punctuation and spacing', () => {
    expect(companyKey('  Globex—Systems  ')).toBe('globex systems');
  });
});

describe('accountNotesToLines', () => {
  it('says nothing when there is nothing recorded', () => {
    expect(accountNotesToLines([])).toEqual([]);
  });

  it('carries the boundary that stops a colleague note being quoted back', () => {
    const lines = accountNotesToLines([note()]).join('\n');
    expect(lines).toContain('quarterly planning cycle');
    expect(lines).toContain('Do not quote them back');
  });

  it('caps the block so background does not become the brief', () => {
    const many = Array.from({ length: 20 }, (_, i) => note({ id: `n${i}`, note: `Fact ${i}` }));
    const lines = accountNotesToLines(many);
    // Header + 8 notes + trailing boundary.
    expect(lines).toHaveLength(10);
    expect(lines.join('\n')).toContain('Fact 7');
    expect(lines.join('\n')).not.toContain('Fact 8');
  });

  it('marks a reply as outranking anything inferred', () => {
    const lines = accountNotesToLines([note({ kind: 'reply', note: 'Not until next year.' })]).join('\n');
    expect(lines).toContain('their words');
  });
});

describe('accountActivityToLines', () => {
  const empty = { draftCount: 0, recipients: [], capabilitiesUsed: [], daysSinceLast: null };

  it('says nothing about an account nobody has written to', () => {
    expect(accountActivityToLines(empty)).toEqual([]);
  });

  it('reports what the team already sent', () => {
    const lines = accountActivityToLines({
      draftCount: 3,
      recipients: ['VP of Sales', 'Head of RevOps'],
      capabilitiesUsed: ['Ramp tracking'],
      daysSinceLast: 2,
    }).join('\n');

    expect(lines).toContain('3');
    expect(lines).toContain('Ramp tracking');
  });
});
