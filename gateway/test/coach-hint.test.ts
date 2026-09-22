import { expect, test } from 'bun:test';
import {
  buildCoachHintPrompt,
  buildHintTranscript,
  hintLanguageName,
  sanitizeHint,
} from '../src/routes/ai/coach-hint.js';

// The shipped prompt, so the interpolation here is the interpolation production does.
const COACH_HINT = 'You are a silent live sales coach observing a practice {{callType}} call. '
  + 'Give exactly ONE short, actionable tip. Respond in {{hintLanguage}}.';

test('hintLanguageName resolves the UI locale to an English language name', () => {
  expect(hintLanguageName('de')).toBe('German');
  expect(hintLanguageName('ru')).toBe('Russian');
  expect(hintLanguageName('uk')).toBe('Ukrainian');
  // Regional tags are what i18next actually hands over in some browsers.
  expect(hintLanguageName('en-GB')).toBe('English');
});

test('hintLanguageName falls back to English rather than throwing', () => {
  // A hint is decorative; a bad locale tag must never be the thing that fails a request.
  expect(hintLanguageName('')).toBe('English');
  expect(hintLanguageName('zz-XX')).toBe('zz');
  expect(hintLanguageName('!!')).toBe('English');
});

test('buildCoachHintPrompt fills both placeholders and de-underscores the call type', () => {
  const prompt = buildCoachHintPrompt(COACH_HINT, { callType: 'cold_call', uiLanguage: 'ru' });
  expect(prompt).toContain('practice cold call call');
  expect(prompt).toContain('Respond in Russian.');
  expect(prompt).not.toContain('{{');
});

test('buildCoachHintPrompt passes a placeholder-free prompt through unchanged', () => {
  const plain = 'Give one short tip.';
  expect(buildCoachHintPrompt(plain, { callType: 'demo', uiLanguage: 'en' })).toBe(plain);
});

test('buildCoachHintPrompt returns null when the prompt artifact has not loaded', () => {
  // Deploys ship code before prompts. Until `coach_hint` exists the route must go quiet, not 500
  // in the middle of a live call.
  expect(buildCoachHintPrompt(undefined, { callType: 'demo', uiLanguage: 'en' })).toBeNull();
});

test('buildHintTranscript labels speakers and keeps only the trailing window', () => {
  const turns = Array.from({ length: 12 }, (_, i) => ({
    role: (i % 2 === 0 ? 'rep' : 'prospect') as 'rep' | 'prospect',
    content: `line ${i}`,
  }));
  const block = buildHintTranscript(turns);
  const lines = block.split('\n');

  expect(lines).toHaveLength(8);
  expect(lines[0]).toBe('REP: line 4');
  expect(lines.at(-1)).toBe('PROSPECT: line 11');
  // The opening turns are gone: a 20-word tip is about what to say next, not about the whole call,
  // and an unbounded transcript is a cost and a latency term on a request that must stay cheap.
  expect(block).not.toContain('line 0');
});

test('sanitizeHint reduces a model answer to one clean line', () => {
  expect(sanitizeHint('  Ask who else owns the budget.  ')).toBe('Ask who else owns the budget.');
  // Models wrap one-liners in quotes despite being told not to, and the panel renders plain text.
  expect(sanitizeHint('"Ask about their timeline."')).toBe('Ask about their timeline.');
  expect(sanitizeHint('«Спросите о бюджете.»')).toBe('Спросите о бюджете.');
  expect(sanitizeHint('Slow down.\n\nLet them finish.')).toBe('Slow down. Let them finish.');
});

test('sanitizeHint treats nothing-to-say as no hint', () => {
  expect(sanitizeHint(undefined)).toBeNull();
  expect(sanitizeHint('')).toBeNull();
  expect(sanitizeHint('   \n  ')).toBeNull();
  expect(sanitizeHint('""')).toBeNull();
});

test('sanitizeHint caps a runaway answer instead of letting it fill the panel', () => {
  const hint = sanitizeHint('x'.repeat(400));
  expect(hint).not.toBeNull();
  expect(hint!.length).toBeLessThanOrEqual(240);
  expect(hint!.endsWith('…')).toBe(true);
});
