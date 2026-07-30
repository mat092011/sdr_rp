import type { Gender } from '../../types';

// Fixed prospect identity per (language × gender): a native name tied to each voice plus the idiomatic
// phone-answer line. Single source of truth for the name shown in setup and the opener turn seeded into the
// transcript. The audio itself is pre-recorded and served by the gateway (GET /ai/opener) so the name is
// never mis-pronounced by live TTS. Signed off 2026-07-29 (train-opener runbook §2).
//
// Names are proper nouns (not translated); lines are idiomatic per language (not calques — e.g. Russian uses
// "Дмитрий слушает", never the third-person "это Дмитрий"). These strings are voice-input data, the same
// category as the filler PHRASES map in the train-eval skill's generate-assets.mjs. Keep them in sync with
// that generator, which bakes the opener audio from this same text.

export type OpenerLang = 'en' | 'de' | 'ru' | 'uk';

export interface OpenerIdentity {
  name: string;
  text: string;
}

export const OPENER_IDENTITY: Record<OpenerLang, Record<Gender, OpenerIdentity>> = {
  en: {
    male: { name: 'James', text: 'Hello, this is James.' },
    female: { name: 'Sarah', text: 'Hi, this is Sarah.' },
  },
  de: {
    male: { name: 'Lukas', text: 'Hallo, hier ist Lukas.' },
    female: { name: 'Anna', text: 'Hallo, hier Anna.' },
  },
  ru: {
    male: { name: 'Дмитрий', text: 'Алло, Дмитрий слушает.' },
    female: { name: 'Елена', text: 'Да, Елена у телефона.' },
  },
  uk: {
    male: { name: 'Олександр', text: 'Алло, Олександр слухає.' },
    female: { name: 'Олена', text: 'Алло, слухаю.' },
  },
};

// Resolve the fixed identity, defaulting to English for any language outside the opener set (matches the
// gateway's graceful fallback — an unknown language just gets the EN clip / live opener).
export function openerIdentity(language: string, gender: Gender): OpenerIdentity {
  const lang = (['en', 'de', 'ru', 'uk'] as const).includes(language as OpenerLang)
    ? (language as OpenerLang)
    : 'en';
  return OPENER_IDENTITY[lang][gender];
}
