import { describe, expect, it } from 'bun:test';
import { FEATURE_EVENT_TYPES } from '../src/plugins/demo.plugin.js';

/**
 * A rejected draft must not spend a demo slot.
 *
 * Both generation routes call track() before returning 502, so before migration
 * 0014 a draft that failed validation was written as `email_generated` and
 * counted against the three-per-day demo quota — the seller paid for output
 * they never received. The event is still recorded, because the violation codes
 * on it are the only measurement of how often the validators reject real
 * traffic; it just carries a type this map does not list.
 *
 * Nothing else in the suite would catch someone adding it back.
 */
describe('demo quota', () => {
  const counted = Object.values(FEATURE_EVENT_TYPES).flat();

  it('does not count a failed generation', () => {
    expect(counted).not.toContain('email_generation_failed');
    expect(counted).not.toContain('sequence_generation_failed');
  });

  it('still counts a delivered one', () => {
    expect(FEATURE_EVENT_TYPES.emails).toContain('email_generated');
    expect(FEATURE_EVENT_TYPES.emails).toContain('sequence_generated');
  });
});
