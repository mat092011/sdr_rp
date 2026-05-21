import { createContext, useContext, useEffect, useCallback, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import i18n, {
  isSupportedLanguage,
  LOCAL_STORAGE_KEY,
  SUPPORTED_LANGUAGES,
  type SupportedLanguage,
} from '../i18n';
import { useAuth } from './AuthContext';
import { userApi } from '../api/gateway';
import { qk } from '../api/queryKeys';
import { STATIC_QUERY } from '../api/queryDefaults';

interface LocaleContextValue {
  language: SupportedLanguage;
  setLanguage: (lang: SupportedLanguage) => void;
  supported: readonly SupportedLanguage[];
}

const LocaleContext = createContext<LocaleContextValue | null>(null);

function readInitialLanguage(): SupportedLanguage {
  if (typeof window === 'undefined') return 'en';
  const stored = window.localStorage.getItem(LOCAL_STORAGE_KEY);
  if (isSupportedLanguage(stored)) return stored;
  const nav = window.navigator?.language?.slice(0, 2).toLowerCase();
  if (isSupportedLanguage(nav)) return nav;
  return 'en';
}

function applyLanguage(lang: SupportedLanguage) {
  if (i18n.language !== lang) {
    void i18n.changeLanguage(lang);
  }
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, lang);
    document.documentElement.lang = lang;
  }
}

export function LocaleProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const hasReconciledRef = useRef(false);
  const [language, setLanguageState] = useState<SupportedLanguage>(() => readInitialLanguage());

  // Apply initial language synchronously on first render
  useEffect(() => {
    applyLanguage(language);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Pull language from server when authenticated; meQuery shared with TenantContext
  const meQuery = useQuery({
    queryKey: qk.me,
    queryFn: () => userApi.getMe(),
    enabled: !!session,
    ...STATIC_QUERY,
  });

  // Reconcile: server value wins for logged-in users on first load,
  // except when DB is still the column default 'en' — in that case local preference wins and syncs to DB.
  useEffect(() => {
    if (!session) {
      hasReconciledRef.current = false;
      return;
    }
    if (!meQuery.data) return;
    if (hasReconciledRef.current) return;
    hasReconciledRef.current = true;

    const dbLang = meQuery.data.language;
    if (!isSupportedLanguage(dbLang) || dbLang === language) return;

    if (language !== 'en') {
      // User has an explicit local preference — keep it and sync to DB
      void userApi.updateMe({ language });
      queryClient.setQueryData(qk.me, { ...meQuery.data, language });
    } else if (dbLang !== 'en') {
      // Local is the device default 'en'; DB has an explicit cross-device preference — apply it
      applyLanguage(dbLang);
      setLanguageState(dbLang);
    }
  }, [session, meQuery.data, language, queryClient]);

  const updateMutation = useMutation({
    mutationFn: (lang: SupportedLanguage) => userApi.updateMe({ language: lang }),
    onSuccess: (data) => {
      queryClient.setQueryData(qk.me, data);
    },
  });

  const setLanguage = useCallback(
    (lang: SupportedLanguage) => {
      if (!isSupportedLanguage(lang)) return;
      applyLanguage(lang);
      setLanguageState(lang);
      if (session) {
        updateMutation.mutate(lang);
      }
    },
    [session, updateMutation],
  );

  return (
    <LocaleContext.Provider value={{ language, setLanguage, supported: SUPPORTED_LANGUAGES }}>
      {children}
    </LocaleContext.Provider>
  );
}

export function useLocale() {
  const ctx = useContext(LocaleContext);
  if (!ctx) throw new Error('useLocale must be used within LocaleProvider');
  return ctx;
}
