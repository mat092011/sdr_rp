import { createContext, useContext } from 'react';
import { type SupportedLanguage } from '../i18n';

export interface LocaleContextValue {
  language: SupportedLanguage;
  setLanguage: (lang: SupportedLanguage) => void;
  supported: readonly SupportedLanguage[];
}

export const LocaleContext = createContext<LocaleContextValue | null>(null);

export function useLocale() {
  const ctx = useContext(LocaleContext);
  if (!ctx) throw new Error('useLocale must be used within LocaleProvider');
  return ctx;
}
