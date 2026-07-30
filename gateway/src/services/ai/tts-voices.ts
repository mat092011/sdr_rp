import { config } from '../../config.js';
import type { TtsVoice } from './contracts.js';

// Persona→voice resolution (Phase B/A2 + Phase B+). The concrete voice is chosen server-side from the
// call persona's { gender, language } so a caller never has to know a Cartesia UUID, and a Standard
// (OpenAI) fallback changes only quality, not the person. Values live in config (env) — chosen in the
// audition and set in the deployed env (staging) — so changing a voice needs no code change (plan §5 B/B+).

export type Gender = 'female' | 'male';

// Missing/unknown gender resolves deterministically so a voiceId + a filler folder always exist.
export function normalizeGender(gender: string | undefined): Gender {
  return gender === 'male' ? 'male' : 'female';
}

// Standard (OpenAI) gender voice — the fallback engine and the Standard-audio default.
export function resolveOpenAiVoice(gender: string | undefined): TtsVoice {
  return (normalizeGender(gender) === 'male' ? config.AI_TTS_VOICE_MALE : config.AI_TTS_VOICE_FEMALE) as TtsVoice;
}

// Normalized `<gender>:<lang>` persona key — the unit both the unsupported-persona list and the voice map
// are keyed by.
function personaKey(gender: string | undefined, language: string | undefined): string {
  const lang = (language ?? config.AI_CARTESIA_LANGUAGE).slice(0, 2).toLowerCase();
  return `${normalizeGender(gender)}:${lang}`;
}

// Personas the HD engine has no voice for (AI_CARTESIA_UNSUPPORTED_PERSONAS, e.g. `female:ru,female:uk`).
// Memoized on the raw string rather than parsed at module load, so this stays a per-call no-op in the hot
// path while tests can still swap the config value.
let unsupportedCache: { raw: string; set: Set<string> } | undefined;
function unsupportedHdPersonas(): Set<string> {
  const raw = config.AI_CARTESIA_UNSUPPORTED_PERSONAS;
  if (unsupportedCache?.raw !== raw) {
    unsupportedCache = {
      raw,
      set: new Set(
        raw.split(',').map((entry) => entry.trim().toLowerCase()).filter((entry) => entry.length > 0),
      ),
    };
  }
  return unsupportedCache.set;
}

// True when the HD engine simply has no voice for this persona, so the caller should synthesize on the
// Standard engine *by design* rather than trying HD and treating the miss as a provider failure.
export function isHdVoiceUnavailable(gender: string | undefined, language: string | undefined): boolean {
  return unsupportedHdPersonas().has(personaKey(gender, language));
}

// HD (Cartesia) voiceId. Precedence: gender+language → gender default → global default. Returns undefined
// only when nothing is configured — the adapter then raises AI_PROVIDER_NOT_CONFIGURED. Note this is only
// consulted for personas that pass isHdVoiceUnavailable(), so the global default can never stand in for a
// language/gender the HD engine cannot actually voice.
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
