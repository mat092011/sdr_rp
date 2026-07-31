import { expect, test } from 'bun:test';
import { IDLE_LINES, resolveIdleLine } from '../src/services/train/idle-lines.js';

// Phase E — the prospect's check-in and sign-off. These are spoken aloud in the call language, so the
// table has to be complete: a missing cell would be silence where the product promises a voice.

const LANGS = ['en', 'de', 'ru', 'uk'] as const;
const KINDS = ['nudge', 'signOff'] as const;
const DIFFICULTIES = [1, 2, 3] as const;

test('every language × kind × personality × difficulty cell has a line', () => {
  for (const lang of LANGS) {
    for (const kind of KINDS) {
      const personas = IDLE_LINES[lang][kind];
      expect(personas.default).toBeDefined();
      for (const [persona, byDifficulty] of Object.entries(personas)) {
        for (const difficulty of DIFFICULTIES) {
          const line = byDifficulty[difficulty];
          expect(typeof line, `${lang}.${kind}.${persona}.${difficulty}`).toBe('string');
          expect(line.trim().length, `${lang}.${kind}.${persona}.${difficulty}`).toBeGreaterThan(0);
        }
      }
    }
  }
});

test('resolveIdleLine picks the personality table when one exists', () => {
  expect(resolveIdleLine('nudge', { language: 'en', personality: 'busy', difficulty: 3 }))
    .toBe(IDLE_LINES.en.nudge.busy![3]);
  expect(resolveIdleLine('signOff', { language: 'de', personality: 'friendly', difficulty: 1 }))
    .toBe(IDLE_LINES.de.signOff.friendly![1]);
});

test('resolveIdleLine falls back to the default table for a personality with no lines of its own', () => {
  // The matrix is intentionally sparse — only `busy` and `friendly` read as different people in six words.
  expect(resolveIdleLine('nudge', { language: 'en', personality: 'analytical', difficulty: 2 }))
    .toBe(IDLE_LINES.en.nudge.default[2]);
  expect(resolveIdleLine('nudge', { language: 'en', difficulty: 2 })).toBe(IDLE_LINES.en.nudge.default[2]);
});

test('resolveIdleLine falls back to English for a language outside the call set', () => {
  // Matches how openerIdentity() degrades — an unsupported language gets English rather than silence.
  expect(resolveIdleLine('signOff', { language: 'pl', difficulty: 2 })).toBe(IDLE_LINES.en.signOff.default[2]);
  expect(resolveIdleLine('signOff', { language: 'ru-RU', difficulty: 2 })).toBe(IDLE_LINES.ru.signOff.default[2]);
});

test('resolveIdleLine treats a missing or out-of-range difficulty as realistic', () => {
  expect(resolveIdleLine('nudge', { language: 'uk' })).toBe(IDLE_LINES.uk.nudge.default[2]);
  expect(resolveIdleLine('nudge', { language: 'uk', difficulty: 9 })).toBe(IDLE_LINES.uk.nudge.default[2]);
});

test('resolveIdleLine interpolates persona placeholders', () => {
  const original = IDLE_LINES.en.nudge.default[2];
  IDLE_LINES.en.nudge.default[2] = 'This is {{name}} at {{company}} — still there?';
  try {
    expect(resolveIdleLine('nudge', {
      language: 'en',
      difficulty: 2,
      persona: { name: 'Sarah', company: 'Acme' },
    })).toBe('This is Sarah at Acme — still there?');
  } finally {
    IDLE_LINES.en.nudge.default[2] = original;
  }
});

test('Russian and Ukrainian lines avoid gendered first-person past-tense verbs', () => {
  // The prospect's gender is a per-call setting, so a line like "я вас загубив/загубила" would be wrong
  // for half of all calls. Guard the few verb forms that would slip through review unnoticed.
  const GENDERED = /\b(я\s+\w*(в|ла)\b)/i;
  for (const lang of ['ru', 'uk'] as const) {
    for (const kind of KINDS) {
      for (const byDifficulty of Object.values(IDLE_LINES[lang][kind])) {
        for (const difficulty of DIFFICULTIES) {
          expect(byDifficulty[difficulty], `${lang}.${kind}.${difficulty}`).not.toMatch(GENDERED);
        }
      }
    }
  }
});
