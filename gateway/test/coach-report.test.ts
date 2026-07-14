import { expect, test } from 'bun:test';
import { parseCoachReport, hasCoachableRepTurns } from '../src/routes/ai/coach-report.js';

const validReport = {
  grade: 'B',
  overallScore: 74,
  summary: 'Solid discovery, weak close.',
  pillars: { opening: { score: 7, feedback: 'Good hook.' }, closing: { score: 4, feedback: 'No next step.' } },
  talkRatio: 0.42,
  bestMoment: { quote: 'What does that cost you today?', why: 'Quantified the pain.' },
};

test('parses a plain JSON coach report', () => {
  const parsed = parseCoachReport(JSON.stringify(validReport));
  expect(parsed?.overallScore).toBe(74);
  expect(parsed?.grade).toBe('B');
  expect(parsed?.pillars.opening?.score).toBe(7);
});

test('parses a report wrapped in markdown fences', () => {
  const parsed = parseCoachReport('```json\n' + JSON.stringify(validReport) + '\n```');
  expect(parsed?.overallScore).toBe(74);
});

test('keeps passthrough fields the schema does not model', () => {
  const parsed = parseCoachReport(JSON.stringify(validReport)) as Record<string, unknown> | null;
  expect(parsed?.bestMoment).toEqual(validReport.bestMoment);
  expect(parsed?.talkRatio).toBe(0.42);
});

test('rejects prose output', () => {
  expect(parseCoachReport('Great call! You handled discovery well.')).toBeNull();
});

test('rejects truncated JSON', () => {
  expect(parseCoachReport(JSON.stringify(validReport).slice(0, 60))).toBeNull();
});

test('rejects a report with missing or empty pillars', () => {
  expect(parseCoachReport(JSON.stringify({ overallScore: 50 }))).toBeNull();
  expect(parseCoachReport(JSON.stringify({ overallScore: 50, pillars: {} }))).toBeNull();
});

test('rejects a report without a numeric overallScore', () => {
  expect(parseCoachReport(JSON.stringify({ overallScore: 'high', pillars: { p: { score: 5, feedback: '' } } }))).toBeNull();
});

test('hasCoachableRepTurns: false when the rep never spoke', () => {
  // The reported bug: a call ended right after the prospect's opener → no rep turn → 422, no AI call.
  expect(hasCoachableRepTurns([])).toBe(false);
  expect(hasCoachableRepTurns([{ role: 'prospect', content: 'Hello, who is this?' }])).toBe(false);
  expect(hasCoachableRepTurns([{ role: 'rep', content: '   ' }])).toBe(false);
});

test('hasCoachableRepTurns: true once the rep has a non-empty turn', () => {
  expect(hasCoachableRepTurns([
    { role: 'prospect', content: 'Hello?' },
    { role: 'rep', content: 'Hi, this is Alex from Acme.' },
  ])).toBe(true);
});
