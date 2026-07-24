import { expect, test } from 'bun:test';
import { evaluatePreSend, cannotDoTopics, heuristicClassifier } from '../src/services/pre-send-gate.service.js';
import { evaluateGraduation } from '../src/services/autonomy.service.js';
import { shouldSample, isFlagged } from '../src/services/qa-sampling.service.js';

// ── cannotDo pre-send gate ────────────────────────────────────────────────

test('gate passes clean content when nothing is configured', () => {
  const d = evaluatePreSend({ body: 'Quick question about your Q3 hiring.' }, []);
  expect(d.verdict).toBe('clean');
  expect(d.mustReview).toBe(false);
});

test('gate forces review when content touches a forbidden pricing topic', () => {
  const d = evaluatePreSend(
    { subject: 'costs', body: 'Our price is $500 per seat per month.' },
    [{ topic: 'pricing' }],
  );
  expect(d.verdict).toBe('blocked');
  expect(d.mustReview).toBe(true);
  expect(d.matchedTopics).toContain('pricing');
});

test('gate does not flag pricing boundary when content avoids the topic', () => {
  const d = evaluatePreSend(
    { subject: 'q3 hiring', body: 'Noticed you are scaling the SDR team. Worth a look?' },
    [{ topic: 'pricing' }],
  );
  expect(d.verdict).toBe('clean');
});

test('gate matches unknown topics on their own key words', () => {
  const d = evaluatePreSend({ body: 'We can offer partnership terms.' }, [{ topic: 'partnership' }]);
  expect(d.matchedTopics).toContain('partnership');
});

test('cannotDoTopics accepts both rule objects and bare strings', () => {
  expect(cannotDoTopics([{ topic: 'pricing' }, 'roadmap'])).toEqual(['pricing', 'roadmap']);
  expect(cannotDoTopics(null)).toEqual([]);
  expect(cannotDoTopics('nope')).toEqual([]);
});

test('classifier is case-insensitive', () => {
  expect(heuristicClassifier.match({ body: 'DISCOUNT available' }, ['discount'])).toContain('discount');
});

// ── autonomy graduation ───────────────────────────────────────────────────

test('graduation requires at least one criterion (empty bar is not eligible)', () => {
  const e = evaluateGraduation({}, { sendCount: 1000, positiveReplyRate: 1, daysActive: 365 });
  expect(e.eligible).toBe(false);
  expect(e.checks).toHaveLength(0);
});

test('graduation eligible only when every set criterion is met', () => {
  const criteria = { minSendCount: 100, minPositiveReplyRate: 0.05, minDaysActive: 14 };
  expect(evaluateGraduation(criteria, { sendCount: 120, positiveReplyRate: 0.06, daysActive: 20 }).eligible).toBe(true);
  expect(evaluateGraduation(criteria, { sendCount: 120, positiveReplyRate: 0.04, daysActive: 20 }).eligible).toBe(false);
});

test('graduation reports per-criterion pass/fail', () => {
  const e = evaluateGraduation({ minSendCount: 100 }, { sendCount: 50, positiveReplyRate: 0, daysActive: 0 });
  expect(e.checks[0]).toMatchObject({ criterion: 'minSendCount', required: 100, actual: 50, met: false });
});

// ── QA sampling ───────────────────────────────────────────────────────────

test('shouldSample only samples auto sends, respecting the rate', () => {
  expect(shouldSample('approval_required', 0.01, 0.2)).toBe(false);
  expect(shouldSample('auto', 0.1, 0.2)).toBe(true);
  expect(shouldSample('auto', 0.5, 0.2)).toBe(false);
});

test('isFlagged flags scores below threshold', () => {
  expect(isFlagged(2, 3)).toBe(true);
  expect(isFlagged(3, 3)).toBe(false);
  expect(isFlagged(5, 3)).toBe(false);
});
