import { config } from '../../config.js';
import type { TtsVoice } from './contracts.js';

// Persona→voice resolution (Phase B/A2 + Phase B+). The concrete voice is chosen server-side from the
// call persona's { gender, language } so a caller never has to know a Cartesia UUID, and a Standard
// (OpenAI) fallback changes only quality, not the person. Values are audition-gated and live in config
// (env), so picking voices after the audition needs no code change (plan §5 B/B+).

export type Gender = 'female' | 'male';

// Missing/unknown gender resolves deterministically so a voiceId + a filler folder always exist.
export function normalizeGender(gender: string | undefined): Gender {
  return gender === 'male' ? 'male' : 'female';
}

// Standard (OpenAI) gender voice — the fallback engine and the Standard-audio default.
export function resolveOpenAiVoice(gender: string | undefined): TtsVoice {
  return (normalizeGender(gender) === 'male' ? config.AI_TTS_VOICE_MALE : config.AI_TTS_VOICE_FEMALE) as TtsVoice;
}

// HD (Cartesia) voiceId. Precedence: gender+language → gender default → global default. Returns undefined
// only when nothing is configured — the adapter then raises AI_PROVIDER_NOT_CONFIGURED.
export function resolveCartesiaVoiceId(gender: string | undefined, language: string | undefined): string | undefined {
  const g = normalizeGender(gender).toUpperCase() as 'FEMALE' | 'MALE';
  const lang = (language ?? config.AI_CARTESIA_LANGUAGE).slice(0, 2).toUpperCase();
  const map = config as unknown as Record<string, string | undefined>;
  return (
    map[`AI_CARTESIA_VOICE_ID_${g}_${lang}`] ??
    map[`AI_CARTESIA_VOICE_ID_${g}`] ??
    config.AI_CARTESIA_VOICE_ID
  );
}
