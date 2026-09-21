import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';

import en from './locales/en/index';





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
 * English is bundled; the other three are fetched when something asks for them.
 *
 * All four used to be static imports, which put 481 KB of JSON — 131 KB gzipped —
 * into the entry chunk of every page, so an English reader of the landing page
 * downloaded the German, Russian and Ukrainian dictionaries, and the `train`,
 * `report` and `admin` namespaces that no marketing page can render. English stays
 * static because it is `fallbackLng`: a missing key in any other language resolves
 * through it synchronously, and making that path await a fetch would mean rendering
 * the key itself for a frame.
 */
const lazyResources: Record<
  Exclude<SupportedLanguage, 'en'>,
  () => Promise<{ default: Record<string, object> }>
> = {
  de: () => import('./locales/de/index'),
  ru: () => import('./locales/ru/index'),
  uk: () => import('./locales/uk/index'),
};

const loaded = new Set<SupportedLanguage>(['en']);

/**
 * Makes a language's dictionaries available, and resolves immediately once they
 * are. Every caller must await this before `changeLanguage`, or the first render
 * in that language shows raw keys — and on a prerendered page, mismatches the
 * server HTML.
 */
export async function loadLanguage(lng: SupportedLanguage): Promise<void> {
  if (loaded.has(lng)) return;
  const bundle = (await lazyResources[lng as Exclude<SupportedLanguage, 'en'>]()).default;
  for (const [ns, table] of Object.entries(bundle)) {
    i18n.addResourceBundle(lng, ns, table, true, true);
  }
  loaded.add(lng);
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
    resources: { en },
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
