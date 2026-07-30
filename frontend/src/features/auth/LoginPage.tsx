import { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { authClient } from '../../lib/authClient';
import { useAuth } from '../../contexts/AuthContext';
import { LoginTabs } from './components/LoginTabs';
import { PasswordForm } from './components/PasswordForm';
import { MagicLinkForm } from './components/MagicLinkForm';
import { ForgotPasswordForm } from './components/ForgotPasswordForm';
import { LanguageSwitcher } from '../../components/LanguageSwitcher';
import { ThemeToggle } from '../../components/ThemeToggle';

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

  const inputClass =
    'w-full bg-surface-input/70 border border-brand/30 text-content-primary placeholder-content-faint rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent';

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);
    try {
      const { error: authError } = await authClient.signIn.email({ email, password });
      if (authError) { setError(authError.message ?? t('login.errors.unexpected')); return; }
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
      const { error: authError } = await authClient.requestPasswordReset({
        email,
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (authError) { setError(authError.message ?? t('login.errors.unexpected')); return; }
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
      const { error: authError } = await authClient.signIn.magicLink({
        email,
        callbackURL: `${window.location.origin}/dashboard`,
      });
      if (authError) { setError(authError.message ?? t('login.errors.unexpected')); return; }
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
    <div
      className="min-h-screen flex flex-col justify-center relative"
      style={{ background: 'rgb(var(--surface-page))' }}
    >
      {/* Top bar: back button (left), theme toggle + language switcher (right) */}
      <div className="absolute top-4 left-4 right-4 z-10 flex items-center justify-between">
        <Link
          to="/"
          className="flex items-center gap-2 text-sm font-medium transition-colors"
          style={{
            color: 'rgb(var(--text-muted))',
            fontFamily: 'Outfit, sans-serif',
            textDecoration: 'none',
          }}
          onMouseEnter={(e) =>
            ((e.currentTarget as HTMLElement).style.color = 'rgb(var(--text-primary))')
          }
          onMouseLeave={(e) =>
            ((e.currentTarget as HTMLElement).style.color = 'rgb(var(--text-muted))')
          }
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M19 12H5" />
            <polyline points="12 19 5 12 12 5" />
          </svg>
          {t('login.back')}
        </Link>

        <div className="flex items-center gap-2">
          <ThemeToggle />
          <LanguageSwitcher />
        </div>
      </div>

      <div className="sm:mx-auto sm:w-full sm:max-w-md px-4">
        {/* Logo — clickable, navigates to landing */}
        <div className="flex justify-center mb-8">
          <Link
            to="/"
            className="flex items-center gap-2"
            style={{ textDecoration: 'none' }}
          >
            <div className="w-9 h-9 rounded-lg bg-brand-600 flex items-center justify-center">
              <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
              </svg>
            </div>
            <span
              className="text-xl font-bold tracking-tight"
              style={{ color: 'rgb(var(--text-primary))' }}
            >
              Neurobound
            </span>
          </Link>
        </div>

        <div
          className="rounded-2xl px-8 py-10"
          style={{
            background: 'rgb(var(--surface-card) / 0.6)',
            border: '1px solid rgb(var(--brand-rgb) / 0.15)',
            backdropFilter: 'blur(var(--blur-card))',
            WebkitBackdropFilter: 'blur(var(--blur-card))',
          }}
        >
          <h1
            className="text-2xl font-bold text-center mb-1"
            style={{ color: 'rgb(var(--text-primary))' }}
          >
            {t('login.title')}
          </h1>
          <p
            className="text-sm text-center mb-8"
            style={{ color: 'rgb(var(--text-muted))' }}
          >
            {t('login.subtitle')}
          </p>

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

        <p className="text-center text-xs mt-6" style={{ color: 'rgb(var(--text-faint))' }}>
          {t('login.support')}{' '}
          <a
            href="mailto:support@sdrplatform.com"
            className="underline"
            style={{ color: 'rgb(var(--text-muted))' }}
          >
            support@sdrplatform.com
          </a>
        </p>
      </div>
    </div>
  );
}
