import { useEffect, useCallback, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import i18n, {
  isSupportedLanguage,
  LOCAL_STORAGE_KEY,
  SUPPORTED_LANGUAGES,
  type SupportedLanguage,
} from '../i18n';
import { useAuth } from './AuthContext';
import { LocaleContext } from './LocaleContext';
import {
  DEFAULT_LOCALE,
  MARKETING_ROUTES,
  isMarketingPath,
  localePath,
  parseLocaleFromPath,
} from '../i18n/routing';
import { userApi } from '../api/gateway';
import { qk } from '../api/queryKeys';
import { STATIC_QUERY } from '../api/queryDefaults';

/** The visitor's own preference, independent of whatever URL they arrived on. */
function readStoredPreference(): SupportedLanguage | null {
  if (typeof window === 'undefined') return null;
  const stored = window.localStorage.getItem(LOCAL_STORAGE_KEY);
  if (isSupportedLanguage(stored)) return stored;
  const nav = window.navigator?.language?.slice(0, 2).toLowerCase();
  if (isSupportedLanguage(nav)) return nav;
  return null;
}

function readInitialLanguage(pathname: string): SupportedLanguage {
  const { locale } = parseLocaleFromPath(pathname);
  // A locale-prefixed marketing URL is an explicit request for that language.
  if (locale !== DEFAULT_LOCALE) return locale;
  // An unprefixed marketing URL is served as prerendered English, so the first
  // render has to be English or it would not match the HTML. `useLocaleRedirect`
  // then moves a visitor with another preference to their own locale's URL.
  if (isMarketingPath(pathname)) return DEFAULT_LOCALE;
  return readStoredPreference() ?? DEFAULT_LOCALE;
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
  const location = useLocation();
  const navigate = useNavigate();
  const hasReconciledRef = useRef(false);
  const [language, setLanguageState] = useState<SupportedLanguage>(() =>
    readInitialLanguage(location.pathname),
  );

  // Captured during the first render, before any effect can overwrite storage with
  // the English the prerendered page was served in.
  const preferredRef = useRef<SupportedLanguage | null>(null);
  if (preferredRef.current === null) preferredRef.current = readStoredPreference() ?? DEFAULT_LOCALE;

  // Apply initial language synchronously on first render
  useEffect(() => {
    applyLanguage(language);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // One-shot: send a visitor who prefers another language from the English URL to
  // the prefixed one, so the address bar, the markup and the preference agree.
  const hasRedirectedRef = useRef(false);
  useEffect(() => {
    if (hasRedirectedRef.current) return;
    hasRedirectedRef.current = true;
    const preferred = preferredRef.current;
    if (!preferred || preferred === DEFAULT_LOCALE) return;
    const { locale, route } = parseLocaleFromPath(location.pathname);
    if (locale !== DEFAULT_LOCALE) return;
    if (!(MARKETING_ROUTES as readonly string[]).includes(route)) return;
    navigate(localePath(preferred, route), { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // On the marketing pages the URL is the source of truth — it has to survive
  // back/forward and deep links, both of which bypass `setLanguage`.
  useEffect(() => {
    if (!isMarketingPath(location.pathname)) return;
    const { locale } = parseLocaleFromPath(location.pathname);
    if (locale === language) return;
    applyLanguage(locale);
    setLanguageState(locale);
  }, [location.pathname, language]);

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
      // Each marketing translation has its own URL; switching language there is a
      // navigation, not just a repaint.
      const { route } = parseLocaleFromPath(location.pathname);
      if ((MARKETING_ROUTES as readonly string[]).includes(route)) {
        navigate(localePath(lang, route));
      }
    },
    [session, updateMutation, location.pathname, navigate],
  );

  return (
    <LocaleContext.Provider value={{ language, setLanguage, supported: SUPPORTED_LANGUAGES }}>
      {children}
    </LocaleContext.Provider>
  );
}
