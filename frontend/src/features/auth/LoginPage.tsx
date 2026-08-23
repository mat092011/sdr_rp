import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Trans, useTranslation } from 'react-i18next';
import { authClient } from '../../lib/authClient';
import { useAuth } from '../../contexts/AuthContext';
import { Field, Form } from '../../components/ui/base';
import { AuthLayout, AuthConfirmation } from './AuthLayout';
import { AuthError, PrimaryButton, SecondaryButton } from './components/controls';

/**
 * Sign in (`STITCH_BRIEF.md` X1).
 *
 * **The tab strip is gone, and that is the substance of this screen's redesign.** Password, Magic
 * Link and Reset were three tabs of equal weight, which said they were three equal ways to get in.
 * They are not: one is how everybody signs in, one is an occasional convenience, and one is not a
 * way to get in at all — it is what you do when you cannot. Making them peers cost the screen its
 * primary action; the password fields were only visible on one third of it.
 *
 * X1 asks for the fields, the button and *a link* to reset. So: the password form is the screen.
 * The magic link is a second action under a rule, sharing the email field above it rather than
 * hiding behind a tab that made you find it first — one email, two ways to proceed. Reset is a
 * link, to `/reset-password`, which is now the screen that owns both halves of that flow.
 *
 * Magic link was kept rather than deleted, which X1's "nothing else" could be read as asking for.
 * That line is a layout instruction — it exists to stop a generator inventing social sign-in
 * buttons — and deleting a shipping capability is not a layout decision. Recorded in roadmap §10.
 */
export function LoginPage() {
  const { t } = useTranslation('auth');
  const navigate = useNavigate();
  const { session, isLoading: authLoading } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [pending, setPending] = useState<'password' | 'magic' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [magicSentTo, setMagicSentTo] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && session) navigate('/dashboard', { replace: true });
  }, [session, authLoading, navigate]);

  const signIn = async () => {
    setError(null);
    setPending('password');
    try {
      const { error: authError } = await authClient.signIn.email({ email, password });
      // No navigate() on success: the session store updates, and the effect above owns the
      // redirect. Two things racing to the same route is how you get a flash of the login form
      // behind the dashboard.
      if (authError) setError(authError.message ?? t('errors.unexpected'));
    } catch {
      setError(t('errors.unexpected'));
    } finally {
      setPending(null);
    }
  };

  const sendMagicLink = async () => {
    // The magic link needs only the email, so it must not be blocked by an empty password field.
    // Validating it here rather than leaning on the form's own pass, which checks both.
    if (email.trim().length === 0) {
      setError(t('errors.emailRequired'));
      return;
    }
    setError(null);
    setPending('magic');
    try {
      const { error: authError } = await authClient.signIn.magicLink({
        email,
        callbackURL: `${window.location.origin}/dashboard`,
      });
      if (authError) setError(authError.message ?? t('errors.unexpected'));
      else setMagicSentTo(email);
    } catch {
      setError(t('errors.unexpected'));
    } finally {
      setPending(null);
    }
  };

  const support = (
    <>
      {t('layout.support')}{' '}
      <a href="mailto:info@neurobound.tech" className="text-content-secondary underline">
        info@neurobound.tech
      </a>
    </>
  );

  if (magicSentTo) {
    return (
      <AuthLayout title={t('magic.sentTitle')} footer={support}>
        <AuthConfirmation
          action={
            <SecondaryButton onClick={() => setMagicSentTo(null)}>
              {t('magic.back')}
            </SecondaryButton>
          }
        >
          <Trans
            i18nKey="magic.sentBody"
            ns="auth"
            values={{ email: magicSentTo }}
            components={{ strong: <span className="font-medium text-content-primary" /> }}
          />
        </AuthConfirmation>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title={t('login.title')} subtitle={t('login.subtitle')} footer={support}>
      <Form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void signIn();
        }}
      >
        <AuthError message={error} />

        <Field.Root
          name="email"
          validate={(value) => (String(value).trim() ? null : t('errors.emailRequired'))}
        >
          <Field.Label>{t('login.email')}</Field.Label>
          <Field.Control
            type="email"
            autoComplete="email"
            aria-required="true"
            placeholder={t('login.emailPlaceholder')}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Field.Error />
        </Field.Root>

        <Field.Root
          name="password"
          validate={(value) => (String(value) ? null : t('errors.passwordRequired'))}
        >
          <div className="flex items-baseline justify-between gap-3">
            <Field.Label>{t('login.password')}</Field.Label>
            {/* The link, not a tab (X1). It goes to the screen that owns the whole reset flow. */}
            <Link
              to="/reset-password"
              className="text-caption text-content-muted underline transition-colors hover:text-content-primary"
            >
              {t('login.forgot')}
            </Link>
          </div>
          <Field.Control
            type="password"
            autoComplete="current-password"
            aria-required="true"
            placeholder={t('login.passwordPlaceholder')}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <Field.Error />
        </Field.Root>

        <PrimaryButton disabled={pending !== null}>
          {pending === 'password' ? t('login.submitting') : t('login.submit')}
        </PrimaryButton>
      </Form>

      {/* The second way in, subordinate to the first and sharing its email field. */}
      <div className="mt-6 border-t border-brand-border pt-5">
        <SecondaryButton disabled={pending !== null} onClick={() => void sendMagicLink()}>
          {pending === 'magic' ? t('magic.submitting') : t('magic.submit')}
        </SecondaryButton>
        <p className="mt-2 text-center text-caption text-content-muted">{t('magic.hint')}</p>
      </div>
    </AuthLayout>
  );
}
