import { afterEach, expect, test } from 'bun:test';
import { config } from '../src/config.js';
import { isHdVoiceUnavailable, normalizeGender, resolveCartesiaVoiceId, resolveOpenAiVoice } from '../src/services/ai/tts-voices.js';

// The resolver reads voice ids off the shared config singleton; snapshot + restore the fields each test
// touches so cases stay independent.
const VOICE_KEYS = [
  'AI_TTS_VOICE_FEMALE', 'AI_TTS_VOICE_MALE', 'AI_CARTESIA_VOICE_ID',
  'AI_CARTESIA_VOICE_ID_FEMALE', 'AI_CARTESIA_VOICE_ID_MALE',
  'AI_CARTESIA_VOICE_ID_FEMALE_DE', 'AI_CARTESIA_VOICE_ID_FEMALE_RU',
  'AI_CARTESIA_VOICE_ID_MALE_EN', 'AI_CARTESIA_UNSUPPORTED_PERSONAS', 'AI_CARTESIA_LANGUAGE',
] as const;
const original = Object.fromEntries(VOICE_KEYS.map((k) => [k, (config as Record<string, unknown>)[k]]));
afterEach(() => {
  for (const k of VOICE_KEYS) (config as Record<string, unknown>)[k] = original[k];
});

test('normalizeGender defaults everything but explicit "male" to female', () => {
  expect(normalizeGender('male')).toBe('male');
  expect(normalizeGender('female')).toBe('female');
  expect(normalizeGender(undefined)).toBe('female');
  expect(normalizeGender('nonbinary')).toBe('female');
});

test('resolveOpenAiVoice maps gender to the configured Standard voices', () => {
  config.AI_TTS_VOICE_FEMALE = 'marin';
  config.AI_TTS_VOICE_MALE = 'cedar';
  expect(resolveOpenAiVoice('female')).toBe('marin');
  expect(resolveOpenAiVoice('male')).toBe('cedar');
  // Unknown/undefined gender resolves to the female voice (matches normalizeGender).
  expect(resolveOpenAiVoice(undefined)).toBe('marin');
});

test('resolveCartesiaVoiceId prefers gender+language, then gender default, then global', () => {
  config.AI_CARTESIA_VOICE_ID = 'global';
  config.AI_CARTESIA_VOICE_ID_FEMALE = 'female-default';
  config.AI_CARTESIA_VOICE_ID_FEMALE_DE = 'female-de';

  // Most specific: gender + language.
  expect(resolveCartesiaVoiceId('female', 'de')).toBe('female-de');
  // A BCP-47-ish tag still keys on the 2-letter language.
  expect(resolveCartesiaVoiceId('female', 'de-DE')).toBe('female-de');
  // No language-specific entry → gender default.
  expect(resolveCartesiaVoiceId('female', 'ru')).toBe('female-default');
  // No gender default (male here) → global fallback.
  expect(resolveCartesiaVoiceId('male', 'en')).toBe('global');
});

test('resolveCartesiaVoiceId returns undefined when nothing is configured', () => {
  config.AI_CARTESIA_VOICE_ID = undefined;
  config.AI_CARTESIA_VOICE_ID_FEMALE = undefined;
  config.AI_CARTESIA_VOICE_ID_MALE = undefined;
  expect(resolveCartesiaVoiceId('female', 'en')).toBeUndefined();
});

test('isHdVoiceUnavailable flags only the listed <gender>:<lang> personas', () => {
  config.AI_CARTESIA_UNSUPPORTED_PERSONAS = 'female:ru,female:uk';

  expect(isHdVoiceUnavailable('female', 'ru')).toBe(true);
  expect(isHdVoiceUnavailable('female', 'uk')).toBe(true);
  // Same language, other gender — supported.
  expect(isHdVoiceUnavailable('male', 'ru')).toBe(false);
  // Same gender, other language — supported.
  expect(isHdVoiceUnavailable('female', 'en')).toBe(false);
  expect(isHdVoiceUnavailable('female', 'de')).toBe(false);
  // A BCP-47-ish tag keys on the 2-letter language, like the voice map.
  expect(isHdVoiceUnavailable('female', 'ru-RU')).toBe(true);
  // Unknown gender normalizes to female (matches normalizeGender + the voice map).
  expect(isHdVoiceUnavailable(undefined, 'uk')).toBe(true);
});

test('isHdVoiceUnavailable tolerates whitespace/casing and an empty list', () => {
  config.AI_CARTESIA_UNSUPPORTED_PERSONAS = ' FEMALE:RU , female:uk ';
  expect(isHdVoiceUnavailable('female', 'ru')).toBe(true);
  expect(isHdVoiceUnavailable('female', 'uk')).toBe(true);

  // Default (nothing unsupported) must never divert a call off the HD engine.
  config.AI_CARTESIA_UNSUPPORTED_PERSONAS = '';
  expect(isHdVoiceUnavailable('female', 'ru')).toBe(false);
  expect(isHdVoiceUnavailable('male', 'en')).toBe(false);
});

test('isHdVoiceUnavailable falls back to AI_CARTESIA_LANGUAGE when the call omits language', () => {
  config.AI_CARTESIA_UNSUPPORTED_PERSONAS = 'female:ru';
  config.AI_CARTESIA_LANGUAGE = 'ru';
  expect(isHdVoiceUnavailable('female', undefined)).toBe(true);
  config.AI_CARTESIA_LANGUAGE = 'en';
  expect(isHdVoiceUnavailable('female', undefined)).toBe(false);
});
