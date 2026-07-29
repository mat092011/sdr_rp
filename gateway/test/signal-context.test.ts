import { describe, expect, it } from 'bun:test';
import { signalToLines } from '../src/services/signal-context.service.js';

// resolveSignalContext() is covered indirectly: its DB half needs a live
// research_runs row, while signalToLines carries the whole prompt contract.

describe('signalToLines', () => {
  it('renders the full typed record', () => {
    const lines = signalToLines({
      summary: 'NexaGrid is hiring 20 AEs across two regions',
      type: 'hiring',
      strength: 'strong',
      eventDate: '2026-07-20',
      sourceQuality: 'primary',
      directness: 'adjacent',
      verified: true,
      candidateOwners: ['VP Sales', 'Head of Enablement'],
      candidateWorkflows: ['new-rep ramp', 'manager-led practice'],
      whyNow: 'More sellers are entering ramp at once',
      relevance: 'Ramp capacity is about to be stressed',
      doesNotProve: ['ramp is slow', 'practice is inconsistent'],
    });
    const text = lines.join('\n');

    expect(text).toContain('NexaGrid is hiring 20 AEs');
    expect(text).toContain('2026-07-20');
    expect(text).toContain('VP Sales');
    expect(text).toContain('new-rep ramp');
    expect(text).toContain('More sellers are entering ramp');
    expect(text).toContain('adjacent');
  });

  // The point of the whole handoff: the caveat has to reach the model as a
  // prohibition, not as background prose it can read past.
  it('states doesNotProve as an explicit prohibition', () => {
    const lines = signalToLines({
      summary: 'Company raised a Series B',
      doesNotProve: ['they have a budget problem', 'they are evaluating vendors'],
    });
    const caveat = lines.find((l) => l.includes('DO NOT CLAIM'));

    expect(caveat).toBeDefined();
    expect(caveat).toContain('they have a budget problem');
    expect(caveat).toContain('they are evaluating vendors');
  });

  it('flags an unverified signal instead of staying silent', () => {
    const lines = signalToLines({ summary: 'Rumoured reorg', verified: false });
    expect(lines.join('\n')).toContain('NOT confirmed');
  });

  it('marks a verified signal as source-checked', () => {
    const lines = signalToLines({ summary: 'Confirmed funding round', verified: true });
    const text = lines.join('\n');
    expect(text).toContain('Source check:');
    expect(text).not.toContain('NOT confirmed');
  });

  // Old runs carry only a summary. They must still produce usable context
  // rather than an empty prompt section.
  it('degrades to a summary line for a pre-Phase-2 signal', () => {
    const lines = signalToLines({ summary: 'Legacy signal text' });
    expect(lines).toEqual(['Trigger/Signal: Legacy signal text']);
  });

  it('omits empty typed fields rather than emitting blank labels', () => {
    const lines = signalToLines({
      summary: 'Some event',
      candidateOwners: [],
      candidateWorkflows: [],
      doesNotProve: [],
      whyNow: '',
    });
    const text = lines.join('\n');
    expect(text).not.toContain('Roles that plausibly own');
    expect(text).not.toContain('Work this touches');
    expect(text).not.toContain('DO NOT CLAIM');
    expect(text).not.toContain('Why now');
  });

  it('returns nothing for an empty signal', () => {
    expect(signalToLines({})).toEqual([]);
  });
});
