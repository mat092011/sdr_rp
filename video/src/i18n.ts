/**
 * The app's English strings, in a bare i18next instance.
 *
 * The components being filmed call `useTranslation('train' | 'research' |
 * 'generate')`, so they need a provider — but not the app's, which detects the
 * browser's language, syncs to the database and lazy-loads namespaces. A render
 * has none of those problems and must not have any of that variance: the same
 * frame has to come out of the same code every time.
 *
 * English on purpose, and it is the same decision the mocks this replaces wrote
 * down: these are pictures of a product whose interface is English. The step's
 * heading and paragraph beside the deck are translated; the screen inside the
 * card is not.
 */
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import common from '../../frontend/src/i18n/locales/en/common.json';
import train from '../../frontend/src/i18n/locales/en/train.json';
import research from '../../frontend/src/i18n/locales/en/research.json';
import generate from '../../frontend/src/i18n/locales/en/generate.json';
import report from '../../frontend/src/i18n/locales/en/report.json';

void i18n.use(initReactI18next).init({
  lng: 'en',
  fallbackLng: 'en',
  defaultNS: 'common',
  resources: { en: { common, train, research, generate, report } },
  interpolation: { escapeValue: false },
});

export default i18n;
