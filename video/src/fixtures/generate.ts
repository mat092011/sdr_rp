/**
 * One generated touch, written from the account in `research.ts`.
 *
 * Deliberately the same account: the card before this one in the deck is the
 * research run these specifics came from, so the two are one story told twice.
 * A lorem-ipsum email would argue against both — the claim in the copy beside
 * this step is that the email is written from that account's own evidence, and
 * the named company, the real figure and the dated event are the whole of it.
 */
export const PROSPECT = {
  name: 'Marcus Webb',
  title: 'VP Sales',
  company: 'Stackline',
  email: 'marcus@stackline.example',
};

/** The product labels each touch with its type and the day it lands. */
export const TOUCH = { n: 1, type: 'Problem Email', day: 'Day 1' };

export const SUBJECT = '12 EU hires, and the ramp behind them';

/** Typed out over the action and response beats. */
export const BODY = `Hi Marcus,

You're hiring twelve SDRs in the EU off the back of the Series B. The number that usually slips at that pace is not headcount, it's the weeks before a new rep is worth calling on.

Meridian AI put their intake through 40 rehearsal calls before week one and cut ramp from eleven weeks to six. Worth fifteen minutes?`;

/** The two phrases lifted from a signal, marked in the body once it has landed. */
export const CITED = ['hiring twelve SDRs in the EU', 'Series B'];



/**
 * The touches after this one, closed.
 *
 * One email is the preview; the sequence is the product, and the fact worth
 * showing is that touch two already exists and knows what touch one said. The
 * type names are `/generate`'s own — the list in `generate.options` — not a
 * framework picker the product does not have.
 */
export const NEXT_TOUCHES = [
  { n: 2, day: 'Day 3', type: 'Bubble Up', subject: 'One number on ramp, then I’ll leave it' },
  { n: 3, day: 'Day 7', type: 'Make It Real', subject: 'What eleven weeks costs at twelve hires' },
];
