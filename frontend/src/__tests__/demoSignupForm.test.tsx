import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import type { ReactNode } from 'react';

const { signupMock, captureMock } = vi.hoisted(() => ({
  signupMock: vi.fn(),
  captureMock: vi.fn(),
}));

vi.mock('../api/gateway', () => ({
  demoApi: { signup: signupMock },
  GatewayError: class GatewayError extends Error {
    constructor(
      public statusCode: number,
      public code: string,
      message: string,
    ) {
      super(message);
    }
  },
}));

vi.mock('../lib/analytics', () => ({ capture: captureMock }));

// The form reads only the current language off it, and LocaleProvider drags in a
// session query and a navigation effect that have nothing to do with these rules.
vi.mock('../contexts/LocaleContext', () => ({
  useLocale: () => ({ language: 'en', setLanguage: vi.fn(), supported: ['en'] }),
}));

import { DemoSignupForm } from '../features/demo/components/DemoSignupForm';

function Wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <QueryClientProvider client={client}>
      <MemoryRouter>{children}</MemoryRouter>
    </QueryClientProvider>
  );
}

function renderForm(onSent = vi.fn()) {
  render(
    <Wrapper>
      <DemoSignupForm onSent={onSent} />
    </Wrapper>,
  );
  return onSent;
}

/** Fills everything except the field named, so one rule can be tested at a time. */
async function fillForm(user: ReturnType<typeof userEvent.setup>, overrides: { email?: string } = {}) {
  await user.type(screen.getByLabelText(/full name/i), 'Ada Lovelace');
  await user.type(screen.getByLabelText(/work email/i), overrides.email ?? 'ada@example.com');
  await user.selectOptions(screen.getByLabelText(/your role/i), 'sdr');
  await user.type(screen.getByLabelText(/company/i), 'Analytical Engines');
  await user.selectOptions(screen.getByLabelText(/country/i), 'GB');
  await user.click(screen.getByLabelText(/at least 18 years old/i));
  await user.click(screen.getByLabelText(/i agree that neurobound/i));
}

describe('DemoSignupForm', () => {
  beforeEach(() => {
    signupMock.mockReset();
    captureMock.mockReset();
    signupMock.mockResolvedValue({ ok: true });
    sessionStorage.clear();
  });

  it('keeps everything typed when one field is wrong', async () => {
    // The brief is explicit: entered data must never be cleared. A form that wipes
    // itself on a typo in the email is the single most common way to lose a signup.
    const user = userEvent.setup();
    renderForm();

    await fillForm(user, { email: 'not-an-email' });
    await user.click(screen.getByRole('button', { name: /try it free/i }));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByLabelText(/full name/i)).toHaveValue('Ada Lovelace');
    expect(screen.getByLabelText(/company/i)).toHaveValue('Analytical Engines');
    expect(screen.getByLabelText(/work email/i)).toHaveValue('not-an-email');
    expect(signupMock).not.toHaveBeenCalled();
  });

  it('describes the invalid field by its own error', async () => {
    const user = userEvent.setup();
    renderForm();

    await fillForm(user, { email: 'not-an-email' });
    await user.click(screen.getByRole('button', { name: /try it free/i }));

    const email = await screen.findByLabelText(/work email/i);
    // Announced, and tied to the control — not a loose paragraph nearby.
    expect(email).toHaveAttribute('aria-invalid', 'true');
    expect(email).toHaveAttribute('aria-describedby', 'demo-email-error');
    expect(document.getElementById('demo-email-error')).toHaveAttribute('role', 'alert');
  });

  it('requires the consent checkbox', async () => {
    const user = userEvent.setup();
    renderForm();

    await user.type(screen.getByLabelText(/full name/i), 'Ada Lovelace');
    await user.type(screen.getByLabelText(/work email/i), 'ada@example.com');
    await user.selectOptions(screen.getByLabelText(/your role/i), 'sdr');
    await user.type(screen.getByLabelText(/company/i), 'Analytical Engines');
    await user.selectOptions(screen.getByLabelText(/country/i), 'GB');
    await user.click(screen.getByLabelText(/at least 18 years old/i));

    await user.click(screen.getByRole('button', { name: /try it free/i }));

    expect(signupMock).not.toHaveBeenCalled();
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });

  it('requires an age confirmation', async () => {
    const user = userEvent.setup();
    renderForm();

    await user.type(screen.getByLabelText(/full name/i), 'Ada Lovelace');
    await user.type(screen.getByLabelText(/work email/i), 'ada@example.com');
    await user.selectOptions(screen.getByLabelText(/your role/i), 'sdr');
    await user.type(screen.getByLabelText(/company/i), 'Analytical Engines');
    await user.selectOptions(screen.getByLabelText(/country/i), 'GB');
    await user.click(screen.getByLabelText(/i agree that neurobound/i));

    await user.click(screen.getByRole('button', { name: /try it free/i }));

    expect(signupMock).not.toHaveBeenCalled();
    expect(await screen.findByText(/confirm that you are at least 18/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/at least 18 years old/i)).toHaveAttribute('aria-invalid', 'true');
  });

  it('does not register twice when the button is pressed twice', async () => {
    // The client half of the double-submit guard. The half that actually holds is
    // the unique index on lower(email) behind the gateway's ON CONFLICT — this one
    // only covers the same tab.
    const user = userEvent.setup();
    let resolve: (value: unknown) => void = () => {};
    signupMock.mockImplementation(() => new Promise((r) => { resolve = r; }));

    renderForm();
    await fillForm(user);

    const submit = screen.getByRole('button', { name: /try it free/i });
    await user.click(submit);
    await user.click(submit);

    expect(signupMock).toHaveBeenCalledTimes(1);
    resolve({ ok: true });
  });

  it('sends no personal data to analytics on success', async () => {
    const user = userEvent.setup();
    const onSent = renderForm();
    await fillForm(user);

    await user.click(screen.getByRole('button', { name: /try it free/i }));

    await waitFor(() => expect(onSent).toHaveBeenCalled());
    // The email goes to Postgres, where a human reads it. The analytics event gets
    // the closed-vocabulary cohort fields and nothing else.
    const [event, props] = captureMock.mock.calls.find(([name]) => name === 'demo_registered')!;
    expect(event).toBe('demo_registered');
    expect(props).not.toHaveProperty('email');
    expect(props).not.toHaveProperty('company');
    expect(props).toMatchObject({ job_role: 'sdr', country: 'GB' });
  });
});
