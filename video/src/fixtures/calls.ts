import type { TranscriptTurn } from '../../../frontend/src/types';

/**
 * One exchange from a cold call, and the point of it is the last line.
 *
 * The prospect is happy with what they have — the objection every cold call meets
 * — and the rep does not argue with it. The warmth meter is what makes the answer
 * legible as a good one: the number moves because of the question, not because of
 * a pitch. The card's copy beside the deck claims a buyer who "objects, changes
 * their mind and interrupts"; this is the first of those three.
 */
export const PERSONA = {
  name: 'Sarah Chen',
  title: 'VP Operations',
  company: 'Northwind Freight',
};

export const CALL_TYPE_LABEL = 'Cold call';

/** Where the handset's timer stands when the scene opens. Two minutes in reads as
 *  a call already underway, which is what makes the exchange below plausible. */
export const ELAPSED_AT_START_S = 134;

export const TURNS: TranscriptTurn[] = [
  { role: 'rep', content: 'Sarah — Alex from Neurobound. Bad time?', timestamp: 1 },
  { role: 'prospect', content: 'Depends what it is. You have thirty seconds.', timestamp: 2 },
  { role: 'rep', content: 'Fair. You run outbound for the freight side — I called about ramp time on new reps.', timestamp: 3 },
  { role: 'prospect', content: "We're pretty happy with what we have.", timestamp: 4 },
];

/** Typed out over the action beat: the answer the meter reacts to. */
export const REP_REPLY = 'What are you measuring happy on right now?';

/** The prospect's answer, which is the result — an objection that turned into a fact. */
export const PROSPECT_REPLY = 'Reply rate, mostly. It has been sliding since spring.';

export const WARMTH_FROM = 6.4;
export const WARMTH_TO = 7.8;
