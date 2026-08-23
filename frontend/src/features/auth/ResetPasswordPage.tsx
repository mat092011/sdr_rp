import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Trans, useTranslation } from 'react-i18next';
import { authClient } from '../../lib/authClient';
import { Field, Form } from '../../components/ui/base';
import { AuthLayout, AuthConfirmation } from './AuthLayout';
import { AuthError, PrimaryButton, PrimaryLink, SecondaryButton } from './components/controls';
import { NewPasswordFields } from './components/NewPasswordFields';

/**
 * Password reset, both halves of it (`STITCH_BRIEF.md` X2 — "request form, and the post-submit
 * confirmation state").
 *
 * The screen now owns the whole flow, which is the change. It used to own only the *second* half:
 * asking for the link was a tab on `/login`, and `/reset-password` handled the token that arrived
 * by email. Splitting one flow across two screens is what produced the defect this replaces —
 * **arriving here without a token rendered a card with a title, a subtitle and nothing else.** The
 * form was behind `ready && (…)` with no other branch, so an expired link, a mangled URL or a
 * plain visit to the path all produced a dead end that did not say anything was wrong.
 *
 * Now the token is what selects between two states of one screen: absent, ask for the link; present,
 * set the password. Both end in a confirmation rather than a silent navigation — the old success
 * path called `navigate('/login')`, so setting a new password looked identical to failing to.
 */
export function ResetPasswordPage() {
  const { t } = useTranslation('auth');
  // Better Auth puts the one-time token in the query string (Supabase used the URL hash).
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const requestLink = async () => {
    setError(null);
    setIsPending(true);
    try {
      const { error: authError } = await authClient.requestPasswordReset({
        email,
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (authError) setError(authError.message ?? t('errors.unexpected'));
      else setSentTo(email);
    } catch {
      setError(t('errors.unexpected'));
    } finally {
      setIsPending(false);
    }
  };

  const setNewPassword = async () => {
    setError(null);
    setIsPending(true);
    try {
      const { error: resetError } = await authClient.resetPassword({
        newPassword: password,
        token: token ?? '',
      });
      // A rejection here is nearly always a link that has expired or been used, and that is worth
      // saying in those words: the previous screen surfaced the raw message, or fell back to
      // "Passwords do not match", which is the one thing it certainly was not.
      if (resetError) setError(resetError.message ?? t('errors.linkExpired'));
      else setDone(true);
    } catch {
      setError(t('errors.unexpected'));
    } finally {
      setIsPending(false);
    }
  };

  const signInLink = <PrimaryLink to="/login">{t('reset.goToSignIn')}</PrimaryLink>;

  const backToSignIn = (
    <Link to="/login" className="text-content-secondary underline">
      {t('layout.backToSignIn')}
    </Link>
  );

  // ── Token present, password already changed ───────────────────────────────
  // No footer here, and that is the point: "Go to sign in" is the primary action, so the footer's
  // "Back to sign in" would be the same destination twice, one line apart.
  if (token && done) {
    return (
      <AuthLayout title={t('reset.doneTitle')} subtitle={t('reset.doneBody')}>
        <AuthConfirmation action={signInLink} />
      </AuthLayout>
    );
  }

  // ── Token present: set the new password ───────────────────────────────────
  if (token) {
    return (
      <AuthLayout title={t('reset.title')} subtitle={t('reset.subtitle')} footer={backToSignIn}>
        <Form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void setNewPassword();
          }}
        >
          <AuthError message={error} />
          <NewPasswordFields
            password={password}
            confirm={confirm}
            onPasswordChange={setPassword}
            onConfirmChange={setConfirm}
            passwordLabel={t('reset.newPassword')}
          />
          <PrimaryButton disabled={isPending}>
            {isPending ? t('reset.submitting') : t('reset.submit')}
          </PrimaryButton>
        </Form>
      </AuthLayout>
    );
  }

  // ── No token, link already requested ──────────────────────────────────────
  if (sentTo) {
    return (
      <AuthLayout title={t('forgot.sentTitle')} footer={backToSignIn}>
        <AuthConfirmation
          action={
            <SecondaryButton onClick={() => { setSentTo(null); setEmail(''); }}>
              {t('forgot.tryAnother')}
            </SecondaryButton>
          }
        >
          <Trans
            i18nKey="forgot.sentBody"
            ns="auth"
            values={{ email: sentTo }}
            components={{ strong: <span className="font-medium text-content-primary" /> }}
          />
        </AuthConfirmation>
      </AuthLayout>
    );
  }

  // ── No token: ask for the link ────────────────────────────────────────────
  return (
    <AuthLayout
      title={t('forgot.title')}
      subtitle={t('forgot.subtitle')}
      footer={backToSignIn}
    >
      <Form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void requestLink();
        }}
      >
        <AuthError message={error} />
        <Field.Root
          name="email"
          validate={(value) => (String(value).trim() ? null : t('errors.emailRequired'))}
        >
          <Field.Label>{t('forgot.email')}</Field.Label>
          <Field.Control
            type="email"
            autoComplete="email"
            aria-required="true"
            placeholder={t('login.emailPlaceholder')}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Field.Description>{t('forgot.hint')}</Field.Description>
          <Field.Error />
        </Field.Root>
        <PrimaryButton disabled={isPending}>
          {isPending ? t('forgot.submitting') : t('forgot.submit')}
        </PrimaryButton>
      </Form>
    </AuthLayout>
  );
}
