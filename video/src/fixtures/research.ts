import type { Signal } from '../../../frontend/src/types';

/**
 * Buying signals found for one account, ranked for one role.
 *
 * The half that makes the feature what it is, and the half a list of company news
 * would leave out: `/research` takes a **target role** and an **industry** and
 * ranks by whether that person could act on the event, not by whether the event
 * happened. So the strongest signal here is the one a VP of Sales owns, and the
 * funding round — the bigger headline — sits under it as context.
 *
 * `verified: true` is not decoration. `SignalCard` reads it to decide between the
 * "grounded" and "unverified" badge, and a demo that showed every signal as
 * unverified would be advertising the failure mode.
 */
export const ACCOUNT = { company: 'Stackline', role: 'VP Sales', industry: 'B2B SaaS' };

export const SIGNALS: Signal[] = [
  {
    id: 's1',
    type: 'hiring',
    strength: 'strong',
    summary: 'Twelve SDR roles opened across the EU in the last three weeks.',
    suggestedFramework: 'B',
    relevance: 'A VP Sales owns ramp time; twelve hires make it the quarter’s problem.',
    eventDate: '2026-08-24',
    sourceQuality: 'primary',
    directness: 'direct',
    verified: true,
    sources: [{ title: 'Stackline careers', url: 'https://stackline.example/careers' }],
  },
  {
    id: 's2',
    type: 'funding',
    strength: 'strong',
    summary: 'Series B — $42M raised, led by Northgate.',
    suggestedFramework: 'A',
    relevance: 'Explains the hiring, and dates it.',
    eventDate: '2026-08-11',
    sourceQuality: 'reputable_secondary',
    directness: 'adjacent',
    verified: true,
    sources: [{ title: 'TechCrunch', url: 'https://example.com/stackline-series-b' }],
  },
  {
    id: 's3',
    type: 'leadership_change',
    strength: 'medium',
    summary: 'New RevOps lead hired from Meridian AI.',
    suggestedFramework: 'C',
    relevance: 'Owns the tooling decision, but has been in seat three weeks.',
    eventDate: '2026-07-30',
    sourceQuality: 'reputable_secondary',
    directness: 'adjacent',
    verified: true,
  },
];
