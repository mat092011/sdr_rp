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
import enProblemReports from './locales/en/problemReports.json';
import enAssistant from './locales/en/assistant.json';

import deCommon from './locales/de/common.json';
import deAuth from './locales/de/auth.json';
import deLanding from './locales/de/landing.json';
import deGenerate from './locales/de/generate.json';
import deResearch from './locales/de/research.json';
import deTrain from './locales/de/train.json';
import deReport from './locales/de/report.json';
import deAdmin from './locales/de/admin.json';
import deProfile from './locales/de/profile.json';
import deCampaigns from './locales/de/campaigns.json';
import deDashboard from './locales/de/dashboard.json';
import deProblemReports from './locales/de/problemReports.json';
import deAssistant from './locales/de/assistant.json';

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
import ruProblemReports from './locales/ru/problemReports.json';
import ruAssistant from './locales/ru/assistant.json';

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
import ukProblemReports from './locales/uk/problemReports.json';
import ukAssistant from './locales/uk/assistant.json';

import enAgents from './locales/en/agents.json';
import deAgents from './locales/de/agents.json';
import ruAgents from './locales/ru/agents.json';
import ukAgents from './locales/uk/agents.json';

import enTeleprompter from './locales/en/teleprompter.json';
import deTeleprompter from './locales/de/teleprompter.json';
import ruTeleprompter from './locales/ru/teleprompter.json';
import ukTeleprompter from './locales/uk/teleprompter.json';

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
  'agents',
  'teleprompter',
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
    problemReports: enProblemReports,
    assistant: enAssistant,
    agents: enAgents,
    teleprompter: enTeleprompter,
  },
  de: {
    common: deCommon,
    auth: deAuth,
    landing: deLanding,
    generate: deGenerate,
    research: deResearch,
    train: deTrain,
    report: deReport,
    admin: deAdmin,
    profile: deProfile,
    campaigns: deCampaigns,
    dashboard: deDashboard,
    problemReports: deProblemReports,
    assistant: deAssistant,
    agents: deAgents,
    teleprompter: deTeleprompter,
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
    problemReports: ruProblemReports,
    assistant: ruAssistant,
    agents: ruAgents,
    teleprompter: ruTeleprompter,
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
    problemReports: ukProblemReports,
    assistant: ukAssistant,
    agents: ukAgents,
    teleprompter: ukTeleprompter,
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
