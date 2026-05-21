import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { LoginTabs } from './components/LoginTabs';
import { PasswordForm } from './components/PasswordForm';
import { MagicLinkForm } from './components/MagicLinkForm';
import { ForgotPasswordForm } from './components/ForgotPasswordForm';
import { LanguageSwitcher } from '../../components/LanguageSwitcher';

type Tab = 'password' | 'magic' | 'forgot';

export function LoginPage() {
  const { t } = useTranslation('auth');
  const navigate = useNavigate();
  const { session, isLoading: authLoading } = useAuth();
  const [tab, setTab] = useState<Tab>('password');

  useEffect(() => {
    if (!authLoading && session) {
      navigate('/dashboard', { replace: true });
    }
  }, [session, authLoading, navigate]);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [magicSent, setMagicSent] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  const inputClass = 'w-full bg-gray-800 border border-gray-700 text-white placeholder-gray-500 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent';

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);
    try {
      const { error: authError } = await supabase.auth.signInWithPassword({ email, password });
      if (authError) { setError(authError.message); return; }
    } catch {
      setError(t('login.errors.unexpected'));
    } finally {
      setIsLoading(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);
    try {
      const { error: authError } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (authError) { setError(authError.message); return; }
      setResetSent(true);
    } catch {
      setError(t('login.errors.unexpected'));
    } finally {
      setIsLoading(false);
    }
  };

  const handleMagicLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);
    try {
      const { error: authError } = await supabase.auth.signInWithOtp({
        email,
        options: { emailRedirectTo: `${window.location.origin}/` },
      });
      if (authError) { setError(authError.message); return; }
      setMagicSent(true);
    } catch {
      setError(t('login.errors.unexpected'));
    } finally {
      setIsLoading(false);
    }
  };

  const handleTabChange = (newTab: Tab) => {
    setTab(newTab);
    setError(null);
    setMagicSent(false);
    setResetSent(false);
  };

  return (
    <div className="min-h-screen bg-gray-950 flex flex-col justify-center relative">
      <div className="absolute top-4 right-4 z-10">
        <LanguageSwitcher />
      </div>
      <div className="sm:mx-auto sm:w-full sm:max-w-md px-4">
        {/* Logo */}
        <div className="flex justify-center mb-8">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-lg bg-brand-600 flex items-center justify-center">
              <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
              </svg>
            </div>
            <span className="text-xl font-bold text-white tracking-tight">Neurobound</span>
          </div>
        </div>

        <div className="bg-gray-900 rounded-2xl border border-gray-700 px-8 py-10">
          <h1 className="text-2xl font-bold text-white text-center mb-1">{t('login.title')}</h1>
          <p className="text-sm text-gray-400 text-center mb-8">{t('login.subtitle')}</p>

          <LoginTabs tab={tab} onTabChange={handleTabChange} />

          {error && (
            <div className="mb-4 bg-red-900/20 border border-red-800 rounded-lg px-4 py-3 text-sm text-red-400">
              {error}
            </div>
          )}

          {tab === 'password' && (
            <PasswordForm
              email={email}
              password={password}
              isLoading={isLoading}
              onEmailChange={setEmail}
              onPasswordChange={setPassword}
              onSubmit={handlePasswordLogin}
              inputClass={inputClass}
            />
          )}

          {tab === 'magic' && (
            <MagicLinkForm
              email={email}
              isLoading={isLoading}
              magicSent={magicSent}
              onEmailChange={setEmail}
              onSubmit={handleMagicLink}
              onReset={() => { setMagicSent(false); setEmail(''); }}
              inputClass={inputClass}
            />
          )}

          {tab === 'forgot' && (
            <ForgotPasswordForm
              email={email}
              isLoading={isLoading}
              resetSent={resetSent}
              onEmailChange={setEmail}
              onSubmit={handleForgotPassword}
              onReset={() => { setResetSent(false); setEmail(''); }}
              inputClass={inputClass}
            />
          )}
        </div>

        <p className="text-center text-xs text-gray-600 mt-6">
          {t('login.support')}{' '}
          <a href="mailto:support@sdrplatform.com" className="text-gray-500 underline hover:text-gray-300">
            support@sdrplatform.com
          </a>
        </p>
      </div>
    </div>
  );
}
