import { expect, test, spyOn, afterEach } from 'bun:test';
import { interpolate } from '../src/services/train-prompts.service.js';
import { logger } from '../src/lib/logger.js';

afterEach(() => {
  // restore any spies so other test files see the real logger
  (logger.warn as unknown as { mockRestore?: () => void }).mockRestore?.();
});

test('interpolate substitutes known placeholders without warning', () => {
  const warn = spyOn(logger, 'warn');
  const out = interpolate('Hello {{name}}, {{title}} at {{company}}.', {
    name: 'Alex',
    title: 'VP',
    company: 'Acme',
  });
  expect(out).toBe('Hello Alex, VP at Acme.');
  expect(warn).not.toHaveBeenCalled();
});

test('interpolate replaces an unresolved placeholder with empty string and warns', () => {
  const warn = spyOn(logger, 'warn').mockImplementation(() => logger);
  const out = interpolate('Intro {{name}} {{renamedToken}} end.', { name: 'Alex' });
  expect(out).toBe('Intro Alex  end.');
  expect(warn).toHaveBeenCalledTimes(1);
  const [payload] = warn.mock.calls[0] as [{ placeholders: string[] }];
  expect(payload.placeholders).toEqual(['renamedToken']);
});

test('interpolate warns once per call listing each distinct unresolved token', () => {
  const warn = spyOn(logger, 'warn').mockImplementation(() => logger);
  interpolate('{{a}} {{b}} {{a}}', {});
  expect(warn).toHaveBeenCalledTimes(1);
  const [payload] = warn.mock.calls[0] as [{ placeholders: string[] }];
  expect(payload.placeholders.sort()).toEqual(['a', 'b']);
});
