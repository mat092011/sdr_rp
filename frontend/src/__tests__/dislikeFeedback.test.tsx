import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import type { UserRole } from '../types';

/**
 * The rule worth protecting here is who may say what good looks like.
 *
 * A dislike from anyone is a verdict; a *rewrite* is training data claiming to
 * be the correct answer, so only a super-admin gets the correction tab. The
 * gateway enforces this independently (403), but the tab is what makes the
 * difference visible, and it is the easiest thing for a refactor to drop.
 */

const { voteMock, useTenantMock } = vi.hoisted(() => ({
  voteMock: vi.fn(),
  useTenantMock: vi.fn(),
}));

vi.mock('../api/gateway', () => ({
  aiApi: {
    voteGeneratedEmail: voteMock,
    generationFeedback: vi.fn(async () => ({ recorded: true, editRatio: null })),
  },
}));

vi.mock('../contexts/TenantContext', () => ({
  useTenant: useTenantMock,
}));

vi.mock('react-i18next', () => ({
  // Keys back as-is: this asserts which control is rendered, not its wording.
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }),
}));

import { FeedbackBar } from '../features/generate/FeedbackBar';

const EMAILS = [{ position: 1, body: 'Hi Maria,\n\nWorth a look?' }];

function setRole(role: UserRole) {
  useTenantMock.mockReturnValue({ tenant: null, role, isLoading: false, isDemo: false, refresh: vi.fn() });
}

function Wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

/** The rewrite box. Queried by role because its only label is the touch header. */
function correctionBox(): HTMLTextAreaElement {
  const dialog = screen.getByRole('dialog');
  const box = within(dialog).getAllByRole('textbox').find((el) => el.tagName === 'TEXTAREA');
  if (!box) throw new Error('no correction textarea rendered');
  return box as HTMLTextAreaElement;
}

function renderBar() {
  return render(
    <Wrapper>
      <FeedbackBar feature="generate" generationId="gen-1" emails={EMAILS} />
    </Wrapper>,
  );
}

describe('FeedbackBar', () => {
  beforeEach(() => {
    voteMock.mockReset();
    voteMock.mockResolvedValue({ id: 'gen-1', liked: true });
    setRole('user');
  });

  it('records a like without asking anything', async () => {
    renderBar();
    fireEvent.click(screen.getByText('feedback.like'));
    await waitFor(() => expect(voteMock).toHaveBeenCalledWith('gen-1', { liked: true }));
  });

  it('shows one feedback pane and no tabs for a non-superadmin', () => {
    renderBar();
    fireEvent.click(screen.getByText('feedback.dislike'));
    expect(screen.getByPlaceholderText('feedback.reasonPlaceholder')).toBeTruthy();
    expect(screen.queryByText('feedback.tabs.correction')).toBeNull();
  });

  it('offers a correction tab to a superadmin', () => {
    setRole('superadmin');
    renderBar();
    fireEvent.click(screen.getByText('feedback.dislike'));
    expect(screen.getByText('feedback.tabs.feedback')).toBeTruthy();

    fireEvent.click(screen.getByText('feedback.tabs.correction'));
    // Prefilled with the generated copy, so a rewrite is an edit not a retype.
    expect(correctionBox().value).toBe(EMAILS[0]!.body);
  });

  it('sends the rewrite as correctedEmails when a superadmin edits it', async () => {
    setRole('superadmin');
    renderBar();
    fireEvent.click(screen.getByText('feedback.dislike'));
    fireEvent.click(screen.getByText('feedback.tabs.correction'));
    fireEvent.change(correctionBox(), {
      target: { value: 'Hi Maria,\n\nThis is what it should have said.' },
    });
    fireEvent.click(screen.getByText('feedback.saveCorrection'));

    await waitFor(() =>
      expect(voteMock).toHaveBeenCalledWith('gen-1', {
        liked: false,
        correctedEmails: [{ position: 1, body: 'Hi Maria,\n\nThis is what it should have said.' }],
      }),
    );
  });

  // Forcing an explanation would cost us the verdict too.
  it('records the dislike when the reason is skipped', async () => {
    renderBar();
    fireEvent.click(screen.getByText('feedback.dislike'));
    fireEvent.click(screen.getByText('feedback.skipReason'));
    await waitFor(() => expect(voteMock).toHaveBeenCalledWith('gen-1', { liked: false }));
  });

  it('hides the vote buttons when nothing was saved', () => {
    render(
      <Wrapper>
        <FeedbackBar feature="generate" generationId={null} emails={EMAILS} onRegenerate={vi.fn()} />
      </Wrapper>,
    );
    expect(screen.queryByText('feedback.like')).toBeNull();
    expect(screen.getByText('feedback.regenerate')).toBeTruthy();
  });
});
