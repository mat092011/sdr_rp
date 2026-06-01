import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { supabase } from '../../lib/supabase';
import { LanguageSwitcher } from '../../components/LanguageSwitcher';
import { BRAND } from '../../i18n';

type SessionState = 'pending' | 'ready' | 'invalid';

function parseHash(hash: string): Record<string, string> {
  const out: Record<string, string> = {};
  const trimmed = hash.startsWith('#') ? hash.slice(1) : hash;
  if (!trimmed) return out;
  for (const part of trimmed.split('&')) {
    const [k, v] = part.split('=');
    if (k) out[decodeURIComponent(k)] = decodeURIComponent(v ?? '');
  }
  return out;
}

export function AcceptInvitePage() {
  const { t } = useTranslation('auth');
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sessionState, setSessionState] = useState<SessionState>('pending');

  // Capture hash synchronously during render — before Supabase's async detectSessionInUrl clears it
  const [initialParams] = useState(() => parseHash(window.location.hash));

  useEffect(() => {
    let cancelled = false;

    async function bindInviteSession() {
      const params = initialParams;
      const accessToken = params.access_token;
      const refreshToken = params.refresh_token;
      const tokenType = params.type;

      if (!accessToken || !refreshToken || tokenType !== 'invite') {
        if (!cancelled) setSessionState('invalid');
        return;
      }

      await supabase.auth.signOut({ scope: 'local' });

      const { error: setErr } = await supabase.auth.setSession({
        access_token: accessToken,
        refresh_token: refreshToken,
      });

      if (cancelled) return;
      if (setErr) {
        setSessionState('invalid');
        return;
      }

      window.history.replaceState(null, '', window.location.pathname);
      setSessionState('ready');
    }

    void bindInviteSession();
    return () => { cancelled = true; };
  }, [initialParams]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirm) {
      setError(t('invite.errors.mismatch'));
      return;
    }
    if (password.length < 8) {
      setError(t('invite.errors.tooShort'));
      return;
    }
    setError(null);
    setIsLoading(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) {
        setError(updateError.message);
        return;
      }
      navigate('/', { replace: true });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col justify-center relative">
      <div className="absolute top-4 right-4 z-10">
        <LanguageSwitcher />
      </div>
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="flex justify-center mb-8">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-lg bg-brand-600 flex items-center justify-center">
              <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
              </svg>
            </div>
            <span className="text-xl font-bold text-gray-900 tracking-tight">Neurobound</span>
          </div>
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-gray-200 px-8 py-10">
          <h1 className="text-2xl font-bold text-gray-900 text-center mb-1">
            {t('invite.welcome', { brand: BRAND })}
          </h1>
          <p className="text-sm text-gray-500 text-center mb-8">{t('invite.subtitle')}</p>

          {sessionState === 'pending' && (
            <div className="flex justify-center py-8">
              <div className="w-6 h-6 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" />
            </div>
          )}

          {sessionState === 'invalid' && (
            <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-sm text-red-700">
              {t('invite.errors.invalidLink')}
            </div>
          )}

          {sessionState === 'ready' && (
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-sm text-red-700">
                  {error}
                </div>
              )}
              <div>
                <label htmlFor="invite-password" className="block text-sm font-medium text-gray-700 mb-1">
                  {t('invite.password')}
                </label>
                <input
                  id="invite-password"
                  type="password"
                  autoComplete="new-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t('invite.placeholders.password')}
                  className="w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent"
                />
              </div>
              <div>
                <label htmlFor="invite-confirm" className="block text-sm font-medium text-gray-700 mb-1">
                  {t('invite.confirmPassword')}
                </label>
                <input
                  id="invite-confirm"
                  type="password"
                  autoComplete="new-password"
                  required
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  placeholder={t('invite.placeholders.confirmPassword')}
                  className="w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent"
                />
              </div>
              <button
                type="submit"
                disabled={isLoading}
                className="w-full bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white font-semibold py-2.5 rounded-lg text-sm transition-colors"
              >
                {isLoading ? t('invite.submitting') : t('invite.submit')}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
