import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';

import enCore from './locales/en/core';





export const SUPPORTED_LANGUAGES = ['en', 'de', 'ru', 'uk'] as const;
export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];

export const LANGUAGE_LABELS: Record<SupportedLanguage, string> = {
  en: 'English',
  de: 'Deutsch',
  ru: 'Русский',
  uk: 'Українська',
};

export const LANGUAGE_SHORT_LABELS: Record<SupportedLanguage, string> = {
  en: 'EN',
  de: 'DE',
  ru: 'RU',
  uk: 'UA',
};

export const LOCAL_STORAGE_KEY = 'nb.lang';

export const BRAND = 'Neurobound';
export const BRAND_LOWER = 'neurobound';

export const NAMESPACES = [
  'common',
  'auth',
  'landing',
  'generate',
  'research',
  'train',
  'report',
  'admin',
  'profile',
  'campaigns',
  'dashboard',
  'problemReports',
  'assistant',
  'demo',
] as const;


/**
 * Dictionaries load in two dimensions: by language, and by whether a namespace can
 * be reached before sign-in.
 *
 * All fourteen namespaces of all four languages used to be static imports — 481 KB
 * of JSON, 131 KB gzipped, in the entry chunk of every page. An English reader of
 * the landing page paid for German, Russian and Ukrainian, and for the `train`,
 * `report` and `admin` vocabularies that no marketing page can render.
 *
 * English `core` stays static. It is `fallbackLng`, so a missing key in any other
 * language resolves through it, and that resolution has to be synchronous or the
 * UI paints the key itself for a frame. Everything else is fetched: `core` when a
 * language is chosen, `app` when the first signed-in route loads.
 */
type Group = 'core' | 'app';
type Bundle = { default: Record<string, object> };

const groups: Record<Group, Record<SupportedLanguage, (() => Promise<Bundle>) | null>> = {
  core: {
    en: null, // already in `resources` below
    de: () => import('./locales/de/core'),
    ru: () => import('./locales/ru/core'),
    uk: () => import('./locales/uk/core'),
  },
  app: {
    en: () => import('./locales/en/app'),
    de: () => import('./locales/de/app'),
    ru: () => import('./locales/ru/app'),
    uk: () => import('./locales/uk/app'),
  },
};

const loaded = new Set<string>(['core:en']);

async function loadGroup(lng: SupportedLanguage, group: Group): Promise<void> {
  const token = `${group}:${lng}`;
  if (loaded.has(token)) return;
  const load = groups[group][lng];
  if (!load) return;
  const bundle = (await load()).default;
  for (const [ns, table] of Object.entries(bundle)) {
    i18n.addResourceBundle(lng, ns, table, true, true);
  }
  loaded.add(token);
}

/**
 * True once anything has asked for the signed-in namespaces. After that a language
 * switch has to bring them along, or the app the visitor is looking at loses half
 * its words on the way to the new language.
 */
let appNamespacesNeeded = false;

/**
 * Makes a language usable, and resolves immediately once it is. Every caller must
 * await this before `changeLanguage`: otherwise the first render in that language
 * shows raw keys, and on a prerendered page it replaces translated markup with
 * English.
 */
export async function loadLanguage(lng: SupportedLanguage): Promise<void> {
  await loadGroup(lng, 'core');
  if (appNamespacesNeeded) await loadGroup(lng, 'app');
}

/** The signed-in half, awaited alongside the first app route's own chunk. */
export async function loadAppNamespaces(lng: SupportedLanguage): Promise<void> {
  appNamespacesNeeded = true;
  await loadGroup(lng, 'app');
}

export function isSupportedLanguage(lang: string | null | undefined): lang is SupportedLanguage {
  return !!lang && (SUPPORTED_LANGUAGES as readonly string[]).includes(lang);
}

// The detector reads `window.location` / `localStorage`; during the prerender build
// there is no browser, and the locale is set explicitly per page instead.
const instance = import.meta.env.SSR ? i18n : i18n.use(LanguageDetector);

instance
  .use(initReactI18next)
  .init({
    resources: { en: enCore },
    lng: import.meta.env.SSR ? 'en' : undefined,
    fallbackLng: 'en',
    supportedLngs: SUPPORTED_LANGUAGES as unknown as string[],
    defaultNS: 'common',
    ns: NAMESPACES as unknown as string[],
    interpolation: { escapeValue: false },
    detection: {
      // `path` first: the marketing pages are prerendered per locale under a path
      // prefix (/de/pricing), so the URL must win over the stored preference or the
      // first client render would not match the server HTML.
      order: ['path', 'localStorage', 'navigator'],
      lookupFromPathIndex: 0,
      lookupLocalStorage: LOCAL_STORAGE_KEY,
      caches: ['localStorage'],
    },
    returnEmptyString: false,
    returnNull: false,
  });

export default i18n;
