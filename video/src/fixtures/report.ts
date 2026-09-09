/**
 * The coach report the call produces, shaped like the screen that draws it.
 *
 * REBUILT AGAINST THE REAL SCREEN. The first version of this fixture was five
 * labels and five numbers, which is what a marketing card wants and about a third
 * of what `/report` shows: the product gives an overall score beside a grade, a
 * written summary, a talk-ratio bar with a verdict on it, and then a breakdown
 * where every pillar carries a paragraph of specific criticism quoting the call
 * back at you. The paragraph is not padding — it is the difference between a
 * scorecard and a coach, and it is the reason the card had room to spare.
 *
 * The scores are chosen so the card says something rather than praising
 * everything: `ScoreBar` cuts at 7 and 5, so 8.4 is green, 6.8 amber and
 * Qualification at 4.6 is the one red bar on the screen. 4.6 and not the 5.1 an
 * earlier version carried, because 5.1 rounds to amber on the product's own
 * thresholds while the copy calls it the weakest — a card that names a failure
 * and colours it "adequate" is the scorecard this step argues against.
 */
export const GRADE = 'B';
export const OVERALL = 71;
export const SUBTITLE = 'Cold call · 23 turns';

/** Rep's share of the talking. `TalkRatioBar` reads under 50% as good. */
export const TALK_RATIO = 46;

export const SUMMARY =
  'Strong open and a clean permission ask. The call turned on one missed question: the prospect named a metric and you moved to the demo instead of qualifying it.';

export const PILLARS = [
  {
    key: 'hook',
    label: 'Hook',
    score: 8.4,
    feedback:
      'Named the reason for the call in the first sentence and asked before continuing — the prospect stayed on the line without pushing back.',
  },
  {
    key: 'qualification',
    label: 'Qualification',
    score: 4.6,
    feedback:
      '“Reply rate, mostly. It has been sliding since spring.” — that is a metric, a direction and a date, and none of the three were followed up. No budget, timeline or owner was established.',
  },
  {
    key: 'value',
    label: 'Value Teaser',
    score: 6.8,
    feedback:
      'The Meridian number landed, but it arrived before the problem it answers had been agreed on.',
  },
  {
    key: 'next',
    label: 'Next Step',
    score: 7.2,
    feedback: 'A dated follow-up, accepted out loud. The address was never confirmed.',
  },
] as const;

export const WEAKEST = 'Qualification';

/**
 * The line the call turned on, quoted back.
 *
 * `/report` puts a best and a worst moment side by side under the breakdown, each
 * a quote with a sentence saying why. One of the two is enough on a card this
 * size, and the best one is the right one to keep: the step's claim is that the
 * product coaches, and praise that cites the exact sentence is a coach.
 */
export const BEST_MOMENT = {
  quote: 'What are you measuring happy on right now?',
  why: 'Turned a brush-off into a number without arguing with it.',
};
