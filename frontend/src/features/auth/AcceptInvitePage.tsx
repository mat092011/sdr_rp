import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { authClient } from '../../lib/authClient';
import { invitesApi } from '../../api/gateway';
import { Spinner } from '../../components/ui';
import { Field, Form } from '../../components/ui/base';
import { AuthLayout } from './AuthLayout';
import { AuthError, PrimaryButton } from './components/controls';
import { NewPasswordFields } from './components/NewPasswordFields';

/**
 * Accept an invite (`STITCH_BRIEF.md` X3): "shows which organisation the user is joining, and
 * collects the name and password needed to finish."
 *
 * Neither of those was possible before, and the reason was not the screen. The browser arrives
 * holding one thing — a one-time token in the query string — and the token says nothing about
 * itself, so the page could only say "Welcome to Neurobound" and ask for a password. Whose
 * workspace, and at which address, were unanswerable. `POST /invites/preview` is what this phase
 * added to answer them; see `gateway/src/services/invite.service.ts` for why a signed-out caller
 * is allowed to ask.
 *
 * Two things the old screen got wrong that were invisible in the code:
 *
 * - It said `// Password set; sign in with it so the invitee lands authenticated.` and then called
 *   `navigate('/login')`. The comment described an intention the code did not carry out: a new
 *   user's reward for setting a password was a login form asking for the password they had just
 *   set. It signs in here.
 * - The name on the account was whatever the admin typed into the invite modal, permanently. The
 *   invitee never saw it and could not correct it, and it is the name the product greets them by.
 *
 * The order of the three calls at the end is load-bearing and documented on the route: name first,
 * because `auth_user.name` rides in the session cookie and Better Auth caches that cookie for five
 * minutes — a name set after sign-in would leave the first screen greeting them by the old one.
 */
export function AcceptInvitePage() {
  const { t } = useTranslation('auth');
  const navigate = useNavigate();
  // Better Auth issues a one-time token in the query string. Accepting an invite is the same
  // underlying flow as a password reset, so there is no session to bind and nothing to rescue
  // from the URL hash before the SDK clears it.
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');

  const [name, setName] = useState('');
  const [nameEdited, setNameEdited] = useState(false);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const {
    data: preview,
    isLoading,
    error: previewError,
  } = useQuery({
    queryKey: ['invitePreview', token],
    queryFn: () => invitesApi.preview(token!),
    enabled: Boolean(token),
    // A single-use token resolves to the same answer every time until it is spent, and this page
    // is open for as long as it takes to choose a password. Refetching on focus would be a
    // request per tab switch, answering a question that cannot have changed.
    retry: false,
    refetchOnWindowFocus: false,
    staleTime: Infinity,
  });

  // The admin typed a name at invite time; it is a starting point, not an answer. Seeded once,
  // then left alone — re-seeding on every render would overwrite what the invitee is typing.
  const suggestedName = preview?.valid ? (preview.name ?? '') : '';
  const nameValue = nameEdited ? name : suggestedName;

  const accept = async () => {
    setError(null);
    setIsPending(true);
    try {
      await invitesApi.setName(token!, nameValue.trim());
      const { error: resetError } = await authClient.resetPassword({
        newPassword: password,
        token: token!,
      });
      if (resetError) {
        setError(resetError.message ?? t('errors.linkExpired'));
        return;
      }
      // Sign in with the password just set, so the invitee lands in the product rather than on a
      // login form asking for it again.
      const { error: signInError } = await authClient.signIn.email({
        email: preview?.valid ? preview.email : '',
        password,
      });
      if (signInError) {
        // The account exists and the password is set, so this is recoverable by signing in — say
        // that, rather than implying the invite failed.
        setError(t('invite.errors.signInAfter'));
        return;
      }
      navigate('/dashboard', { replace: true });
    } catch {
      setError(t('errors.unexpected'));
    } finally {
      setIsPending(false);
    }
  };

  const organisation = preview?.valid ? preview.organisation : null;
  const title = organisation ? t('invite.titleWithOrg', { organisation }) : t('invite.title');

  const backToSignIn = (
    <Link to="/login" className="text-content-secondary underline">
      {t('layout.backToSignIn')}
    </Link>
  );

  // ── The link itself is missing, dead or unreadable ────────────────────────
  // `previewError` is a transport failure, not a verdict on the token; it is folded in here
  // because from the invitee's side both mean "this did not work, ask for another one".
  const failure = !token
    ? 'invalidLink'
    : previewError
      ? 'unreachable'
      : preview && !preview.valid
        ? (preview.reason === 'expired' ? 'expiredLink' : 'invalidLink')
        : null;

  if (failure) {
    return (
      <AuthLayout title={t('invite.title')} subtitle={t('invite.subtitle')} footer={backToSignIn}>
        <AuthError message={t(`invite.errors.${failure}`)} />
      </AuthLayout>
    );
  }

  if (isLoading || !preview?.valid) {
    return (
      <AuthLayout title={t('invite.title')} subtitle={t('invite.subtitle')} footer={backToSignIn}>
        <div className="flex justify-center py-8">
          <Spinner />
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title={title} subtitle={t('invite.subtitle')} footer={backToSignIn}>
      <Form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void accept();
        }}
      >
        <AuthError message={error} />

        {/* Which account this is. An invite sent to the wrong mailbox is catchable here and
            nowhere later — after the password is set it is somebody else's account. */}
        <div className="rounded-card border border-brand-border bg-brand-surface px-3.5 py-2.5">
          <p className="text-caption text-content-muted">{t('invite.joiningAs')}</p>
          <p className="truncate text-label font-medium text-content-primary">{preview.email}</p>
        </div>

        <Field.Root
          name="name"
          validate={(value) => (String(value).trim() ? null : t('errors.nameRequired'))}
        >
          <Field.Label>{t('invite.name')}</Field.Label>
          <Field.Control
            type="text"
            autoComplete="name"
            aria-required="true"
            placeholder={t('invite.namePlaceholder')}
            value={nameValue}
            onChange={(e) => { setNameEdited(true); setName(e.target.value); }}
          />
          <Field.Description>{t('invite.nameHint')}</Field.Description>
          <Field.Error />
        </Field.Root>

        <NewPasswordFields
          password={password}
          confirm={confirm}
          onPasswordChange={setPassword}
          onConfirmChange={setConfirm}
          passwordLabel={t('invite.password')}
        />

        <PrimaryButton disabled={isPending}>
          {isPending ? t('invite.submitting') : t('invite.submit')}
        </PrimaryButton>
      </Form>
    </AuthLayout>
  );
}
