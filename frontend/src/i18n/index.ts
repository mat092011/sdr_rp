import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';

import enCommon from './locales/en/common.json';
import enAuth from './locales/en/auth.json';
import enLanding from './locales/en/landing.json';
import enGenerate from './locales/en/generate.json';
import enResearch from './locales/en/research.json';
import enTrain from './locales/en/train.json';
import enReport from './locales/en/report.json';
import enAdmin from './locales/en/admin.json';
import enProfile from './locales/en/profile.json';
import enCampaigns from './locales/en/campaigns.json';
import enDashboard from './locales/en/dashboard.json';
import enSequences from './locales/en/sequences.json';
import enProblemReports from './locales/en/problemReports.json';

import ruCommon from './locales/ru/common.json';
import ruAuth from './locales/ru/auth.json';
import ruLanding from './locales/ru/landing.json';
import ruGenerate from './locales/ru/generate.json';
import ruResearch from './locales/ru/research.json';
import ruTrain from './locales/ru/train.json';
import ruReport from './locales/ru/report.json';
import ruAdmin from './locales/ru/admin.json';
import ruProfile from './locales/ru/profile.json';
import ruCampaigns from './locales/ru/campaigns.json';
import ruDashboard from './locales/ru/dashboard.json';
import ruSequences from './locales/ru/sequences.json';
import ruProblemReports from './locales/ru/problemReports.json';

import ukCommon from './locales/uk/common.json';
import ukAuth from './locales/uk/auth.json';
import ukLanding from './locales/uk/landing.json';
import ukGenerate from './locales/uk/generate.json';
import ukResearch from './locales/uk/research.json';
import ukTrain from './locales/uk/train.json';
import ukReport from './locales/uk/report.json';
import ukAdmin from './locales/uk/admin.json';
import ukProfile from './locales/uk/profile.json';
import ukCampaigns from './locales/uk/campaigns.json';
import ukDashboard from './locales/uk/dashboard.json';
import ukSequences from './locales/uk/sequences.json';
import ukProblemReports from './locales/uk/problemReports.json';

export const SUPPORTED_LANGUAGES = ['en', 'ru', 'uk'] as const;
export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];

export const LANGUAGE_LABELS: Record<SupportedLanguage, string> = {
  en: 'English',
  ru: 'Русский',
  uk: 'Українська',
};

export const LANGUAGE_SHORT_LABELS: Record<SupportedLanguage, string> = {
  en: 'EN',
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
  'sequences',
  'problemReports',
] as const;

const resources = {
  en: {
    common: enCommon,
    auth: enAuth,
    landing: enLanding,
    generate: enGenerate,
    research: enResearch,
    train: enTrain,
    report: enReport,
    admin: enAdmin,
    profile: enProfile,
    campaigns: enCampaigns,
    dashboard: enDashboard,
    sequences: enSequences,
    problemReports: enProblemReports,
  },
  ru: {
    common: ruCommon,
    auth: ruAuth,
    landing: ruLanding,
    generate: ruGenerate,
    research: ruResearch,
    train: ruTrain,
    report: ruReport,
    admin: ruAdmin,
    profile: ruProfile,
    campaigns: ruCampaigns,
    dashboard: ruDashboard,
    sequences: ruSequences,
    problemReports: ruProblemReports,
  },
  uk: {
    common: ukCommon,
    auth: ukAuth,
    landing: ukLanding,
    generate: ukGenerate,
    research: ukResearch,
    train: ukTrain,
    report: ukReport,
    admin: ukAdmin,
    profile: ukProfile,
    campaigns: ukCampaigns,
    dashboard: ukDashboard,
    sequences: ukSequences,
    problemReports: ukProblemReports,
  },
};

export function isSupportedLanguage(lang: string | null | undefined): lang is SupportedLanguage {
  return !!lang && (SUPPORTED_LANGUAGES as readonly string[]).includes(lang);
}

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources,
    fallbackLng: 'en',
    supportedLngs: SUPPORTED_LANGUAGES as unknown as string[],
    defaultNS: 'common',
    ns: NAMESPACES as unknown as string[],
    interpolation: { escapeValue: false },
    detection: {
      order: ['localStorage', 'navigator'],
      lookupLocalStorage: LOCAL_STORAGE_KEY,
      caches: ['localStorage'],
    },
    returnEmptyString: false,
    returnNull: false,
  });

export default i18n;
