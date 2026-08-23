import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const { previewMock, setNameMock, resetPasswordMock, requestPasswordResetMock, signInEmailMock } =
  vi.hoisted(() => ({
    previewMock: vi.fn(),
    setNameMock: vi.fn(),
    resetPasswordMock: vi.fn(),
    requestPasswordResetMock: vi.fn(),
    signInEmailMock: vi.fn(),
  }));

vi.mock('../api/gateway', () => ({
  invitesApi: { preview: previewMock, setName: setNameMock },
}));

vi.mock('../lib/authClient', () => ({
  authClient: {
    resetPassword: resetPasswordMock,
    requestPasswordReset: requestPasswordResetMock,
    signIn: { email: signInEmailMock },
  },
}));

vi.mock('../contexts/LocaleContext', () => ({
  useLocale: () => ({ language: 'en', setLanguage: vi.fn(), supported: ['en'] }),
}));

vi.mock('../contexts/ThemeContext', () => ({
  useTheme: () => ({ theme: 'dark', toggle: vi.fn() }),
}));

import { ResetPasswordPage } from '../features/auth/ResetPasswordPage';
import { AcceptInvitePage } from '../features/auth/AcceptInvitePage';
import i18n from '../i18n';

const t = (key: string, vars?: Record<string, unknown>) => i18n.t(key, { ns: 'auth', ...vars });

function renderAt(path: string, element: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>{element}</MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

/**
 * `/reset-password` owns both halves of the reset flow as of Phase 6, and the reason it has to is
 * the defect the first test pins: the screen used to render its form behind `ready && (…)` with no
 * other branch, so arriving without a token produced a card with a title, a subtitle and nothing
 * in it. Every expired link in production landed there.
 */
describe('ResetPasswordPage', () => {
  it('asks for an email when there is no token, instead of rendering an empty card', () => {
    renderAt('/reset-password', <ResetPasswordPage />);

    expect(screen.getByRole('heading', { name: t('forgot.title') })).toBeInTheDocument();
    expect(screen.getByLabelText(t('forgot.email'))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: t('forgot.submit') })).toBeInTheDocument();
    // And crucially not the other half — a password field with no token to spend it on.
    expect(screen.queryByLabelText(t('reset.newPassword'))).toBeNull();
  });

  it('asks for a new password when a token is present', () => {
    renderAt('/reset-password?token=abc', <ResetPasswordPage />);

    expect(screen.getByLabelText(t('reset.newPassword'))).toBeInTheDocument();
    expect(screen.getByLabelText(t('password.confirm'))).toBeInTheDocument();
    expect(screen.queryByLabelText(t('forgot.email'))).toBeNull();
  });

  it('reports an empty email in the app language rather than the browser default', async () => {
    // The whole reason these fields carry no `required`: a native constraint message is localised
    // by the browser, so a German UI in an English browser would answer in English. See the note
    // in components/ui/base/Field.tsx.
    const user = userEvent.setup();
    renderAt('/reset-password', <ResetPasswordPage />);

    await user.click(screen.getByRole('button', { name: t('forgot.submit') }));

    expect(await screen.findByText(t('errors.emailRequired'))).toBeInTheDocument();
    expect(requestPasswordResetMock).not.toHaveBeenCalled();
  });

  it('blocks the submit when the two passwords disagree, and says so on the confirmation field', async () => {
    const user = userEvent.setup();
    renderAt('/reset-password?token=abc', <ResetPasswordPage />);

    await user.type(screen.getByLabelText(t('reset.newPassword')), 'correct-horse');
    const confirm = screen.getByLabelText(t('password.confirm'));
    await user.type(confirm, 'correct-hors');
    await user.click(screen.getByRole('button', { name: t('reset.submit') }));

    // Attached to the input, not floating above the form the way the old detached error div was.
    await waitFor(() => expect(confirm).toHaveAccessibleDescription(t('errors.mismatch')));
    expect(resetPasswordMock).not.toHaveBeenCalled();
  });

  it('confirms the change instead of silently navigating away', async () => {
    const user = userEvent.setup();
    resetPasswordMock.mockResolvedValue({ error: null });
    renderAt('/reset-password?token=abc', <ResetPasswordPage />);

    await user.type(screen.getByLabelText(t('reset.newPassword')), 'correct-horse');
    await user.type(screen.getByLabelText(t('password.confirm')), 'correct-horse');
    await user.click(screen.getByRole('button', { name: t('reset.submit') }));

    // The old success path called navigate('/login'), which made succeeding and failing look
    // identical from the user's side.
    expect(await screen.findByText(t('reset.doneTitle'))).toBeInTheDocument();
  });
});

/**
 * `/accept-invite` gained the one thing X3 asks for and it could not previously know: whose
 * workspace this is. The token is resolved by `POST /invites/preview` before anything is shown.
 */
describe('AcceptInvitePage', () => {
  it('names the organisation and the address being joined', async () => {
    previewMock.mockResolvedValue({
      valid: true,
      organisation: 'Northwind Freight',
      email: 'jane@northwind.example',
      name: 'Jane Smith',
    });
    renderAt('/accept-invite?token=abc', <AcceptInvitePage />);

    expect(
      await screen.findByRole('heading', {
        name: t('invite.titleWithOrg', { organisation: 'Northwind Freight' }),
      }),
    ).toBeInTheDocument();
    // Shown so an invite sent to the wrong mailbox is catchable here rather than after the
    // password is set, at which point it is somebody else's account.
    expect(screen.getByText('jane@northwind.example')).toBeInTheDocument();
  });

  it('seeds the name the admin typed, and lets it be corrected', async () => {
    const user = userEvent.setup();
    previewMock.mockResolvedValue({
      valid: true,
      organisation: 'Northwind Freight',
      email: 'jane@northwind.example',
      name: 'Jane Smith',
    });
    renderAt('/accept-invite?token=abc', <AcceptInvitePage />);

    const nameField = await screen.findByLabelText(t('invite.name'));
    expect(nameField).toHaveValue('Jane Smith');

    await user.clear(nameField);
    await user.type(nameField, 'Jane R. Smith');
    expect(nameField).toHaveValue('Jane R. Smith');
  });

  it('sets the name before the password, so the first session carries it', async () => {
    const user = userEvent.setup();
    const order: string[] = [];
    previewMock.mockResolvedValue({
      valid: true,
      organisation: 'Northwind Freight',
      email: 'jane@northwind.example',
      name: 'Jane Smith',
    });
    setNameMock.mockImplementation(async () => { order.push('name'); });
    resetPasswordMock.mockImplementation(async () => { order.push('password'); return { error: null }; });
    signInEmailMock.mockImplementation(async () => { order.push('signIn'); return { error: null }; });

    renderAt('/accept-invite?token=abc', <AcceptInvitePage />);
    await screen.findByLabelText(t('invite.name'));
    await user.type(screen.getByLabelText(t('invite.password')), 'correct-horse');
    await user.type(screen.getByLabelText(t('password.confirm')), 'correct-horse');
    await user.click(screen.getByRole('button', { name: t('invite.submit') }));

    // `auth_user.name` rides in the session cookie and Better Auth caches it for five minutes, so
    // a name written after sign-in would leave the first screen greeting them by the old one.
    await waitFor(() => expect(order).toEqual(['name', 'password', 'signIn']));
    expect(signInEmailMock).toHaveBeenCalledWith({
      email: 'jane@northwind.example',
      password: 'correct-horse',
    });
  });

  it('tells an expired link apart from a broken one', async () => {
    previewMock.mockResolvedValue({ valid: false, reason: 'expired' });
    renderAt('/accept-invite?token=abc', <AcceptInvitePage />);

    expect(await screen.findByRole('alert')).toHaveTextContent(t('invite.errors.expiredLink'));
  });

  it('does not ask the server about a link that carries no token', async () => {
    renderAt('/accept-invite', <AcceptInvitePage />);

    expect(await screen.findByRole('alert')).toHaveTextContent(t('invite.errors.invalidLink'));
    expect(previewMock).not.toHaveBeenCalled();
  });
});
