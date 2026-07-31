import { afterAll, beforeAll, expect, test } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import bundled from '../src/prompts/baseline.json';
import {
  getLastLoad,
  getPromptsSource,
  getPromptsVersion,
  getTrainPrompts,
  loadPrompts,
} from '../src/services/global-prompts.js';
import { buildChatPromptParts } from '../src/services/train-prompt-builder.js';

/**
 * Prompts deploy independently of the app now, so the loader is the only thing standing between a
 * bad artifact and every AI route. These tests pin the behaviour the deploy pipeline relies on:
 * a valid artifact swaps in, an invalid one is refused *and the previous prompts keep serving*.
 */

let dir: string;

function writeBundle(overrides: Partial<typeof bundled> & { train?: Record<string, string> }) {
  writeFileSync(
    join(dir, 'prompts.json'),
    JSON.stringify({ ...bundled, ...overrides, train: { ...bundled.train, ...overrides.train } }),
  );
}

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'prompts-'));
});

afterAll(() => {
  rmSync(dir, { recursive: true, force: true });
  loadPrompts(undefined);
});

test('no PROMPTS_DIR falls back to the bundled baseline', () => {
  const result = loadPrompts(undefined);
  expect(result.ok).toBe(true);
  expect(result.source).toBe('bundled');
  expect(getPromptsSource()).toBe('bundled');
  expect(getTrainPrompts().chat_system.length).toBeGreaterThan(0);
});

test('a valid artifact is activated and reported', () => {
  writeBundle({ version: 'v2026.07.31-1', train: { chat_system: `MARKER ${bundled.train.chat_system}` } });

  const result = loadPrompts(dir);

  expect(result.ok).toBe(true);
  expect(result.source).toBe('dir');
  expect(getPromptsVersion()).toBe('v2026.07.31-1');
  expect(getTrainPrompts().chat_system.startsWith('MARKER')).toBe(true);
});

test('an artifact using a placeholder the gateway never supplies is REJECTED and the previous one keeps serving', () => {
  // The coach outage in miniature: the prompt asks for {{bogus}}, the call site sends no such var.
  writeBundle({ version: 'v2026.07.31-2', train: { chat_system: `${bundled.train.chat_system}\n{{bogus}}` } });

  const result = loadPrompts(dir);

  expect(result.ok).toBe(false);
  expect(result.errors?.some((e) => e.includes('chat_system') && e.includes('bogus'))).toBe(true);
  // Still on the last good artifact — this is the property the deploy pipeline depends on.
  expect(getPromptsVersion()).toBe('v2026.07.31-1');
  expect(getTrainPrompts().chat_system.startsWith('MARKER')).toBe(true);
});

test('an artifact dropping a required placeholder is rejected', () => {
  writeBundle({
    version: 'v2026.07.31-3',
    train: { chat_system: 'Respond in {{language}} only.' }, // loses {{difficultyPrompt}}
  });

  const result = loadPrompts(dir);

  expect(result.ok).toBe(false);
  expect(result.errors?.some((e) => e.includes('difficultyPrompt'))).toBe(true);
  expect(getPromptsVersion()).toBe('v2026.07.31-1');
});

test('a placeholder inside an injected matrix fragment is rejected', () => {
  // chat_matrix_* is substituted as a VALUE into chat_system, and String.replace does not rescan
  // inserted text — so a {{token}} here would reach the model literally.
  writeBundle({
    version: 'v2026.07.31-4',
    train: { chat_matrix_cold_call_warm: `${bundled.train.chat_matrix_cold_call_warm}\n{{sneaky}}` },
  });

  const result = loadPrompts(dir);

  expect(result.ok).toBe(false);
  expect(result.errors?.some((e) => e.includes('chat_matrix_cold_call_warm'))).toBe(true);
  expect(getPromptsVersion()).toBe('v2026.07.31-1');
});

test('an unreadable artifact keeps the previous prompts instead of throwing', () => {
  writeFileSync(join(dir, 'prompts.json'), 'not json at all');

  const result = loadPrompts(dir);

  expect(result.ok).toBe(false);
  expect(getPromptsVersion()).toBe('v2026.07.31-1');
  expect(getLastLoad().ok).toBe(false);
});

test('the Train system prompt builds entirely from the bundle — no database involved', () => {
  loadPrompts(undefined);

  const parts = buildChatPromptParts(
    {
      callType: 'cold_call',
      persona: { name: 'Dana Reyes', title: 'VP Eng', company: 'Acme', personality: 'skeptical' },
      language: 'de',
      difficulty: 3,
      currentWarmth: 5,
      history: [],
      userMessage: 'Hi Dana, do you have thirty seconds?',
    },
    getTrainPrompts(),
  );

  const system = parts[0]!.content;
  expect(system).not.toContain('{{'); // every placeholder resolved
  expect(system).toContain('Dana Reyes');
  expect(system).toContain('German'); // language code resolved to a display name
  // difficulty 3 pulls chat_matrix_cold_call_brutal, personality pulls chat_personality_skeptical;
  // both are substituted as values, so their presence proves the whole chain resolved.
  expect(system.length).toBeGreaterThan(getTrainPrompts().chat_system.length);
  expect(parts[parts.length - 1]!.content).toContain('thirty seconds');
});
