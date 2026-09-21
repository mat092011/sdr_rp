import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const { consentStatusMock, setConsentMock, onAnalyticsReadyMock, useLocaleMock } = vi.hoisted(() => ({
  consentStatusMock: vi.fn(),
  setConsentMock: vi.fn(),
  // The SDK now arrives in its own chunk, so the banner subscribes instead of
  // reading once on mount. The default stands in for "already loaded": fire
  // straight away, exactly as the real `onAnalyticsReady` does when a client
  // exists. One test below overrides it to pin the late-arrival case.
  onAnalyticsReadyMock: vi.fn((listener: () => void) => {
    listener();
    return () => {};
  }),
  useLocaleMock: vi.fn(),
}));

vi.mock('../lib/analytics', () => ({
  consentStatus: consentStatusMock,
  setConsent: setConsentMock,
  onAnalyticsReady: onAnalyticsReadyMock,
}));

vi.mock('../contexts/LocaleContext', () => ({
  useLocale: useLocaleMock,
}));

import { ConsentBanner } from '../components/ConsentBanner';
import i18n from '../i18n';

function renderBanner() {
  return render(
    <MemoryRouter>
      <ConsentBanner />
    </MemoryRouter>,
  );
}

const acceptLabel = () => i18n.t('consent.accept', { ns: 'common' });
const declineLabel = () => i18n.t('consent.decline', { ns: 'common' });

describe('ConsentBanner', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    onAnalyticsReadyMock.mockImplementation((listener: () => void) => {
      listener();
      return () => {};
    });
    useLocaleMock.mockReturnValue({ language: 'en', setLanguage: vi.fn(), supported: ['en'] });
  });

  it('appears when the SDK finishes loading after the banner has mounted', () => {
    // The regression this guards: posthog-js is fetched in its own chunk, so on a
    // cold visit the banner mounts before any client exists. If it only read the
    // status once on mount it would see null and never ask — and the visitors it
    // would fail on are precisely those who have not answered yet.
    let notify: (() => void) | null = null;
    onAnalyticsReadyMock.mockImplementation((listener: () => void) => {
      notify = listener;
      return () => {};
    });
    consentStatusMock.mockReturnValue(null);

    renderBanner();
    expect(screen.queryByRole('region')).toBeNull();

    consentStatusMock.mockReturnValue('pending');
    act(() => notify?.());

    expect(screen.getByRole('region')).toBeTruthy();
  });

  it('stays hidden when analytics is not running at all', () => {
    // No key in this environment, so there is no client and nothing to consent to —
    // asking anyway would be a banner about a tracker that does not exist.
    consentStatusMock.mockReturnValue(null);
    renderBanner();
    expect(screen.queryByRole('region')).toBeNull();
  });

  it.each(['granted', 'denied'] as const)('stays hidden once the choice is %s', (status) => {
    consentStatusMock.mockReturnValue(status);
    renderBanner();
    expect(screen.queryByRole('region')).toBeNull();
  });

  it('asks while the choice is still pending', () => {
    consentStatusMock.mockReturnValue('pending');
    renderBanner();
    expect(screen.getByRole('region')).toBeInTheDocument();
    expect(screen.getByText(i18n.t('consent.message', { ns: 'common' }))).toBeInTheDocument();
  });

  it('records acceptance and dismisses itself', () => {
    consentStatusMock.mockReturnValue('pending');
    renderBanner();

    fireEvent.click(screen.getByText(acceptLabel()));

    expect(setConsentMock).toHaveBeenCalledWith(true);
    expect(screen.queryByRole('region')).toBeNull();
  });

  it('records refusal and dismisses itself', () => {
    consentStatusMock.mockReturnValue('pending');
    renderBanner();

    fireEvent.click(screen.getByText(declineLabel()));

    expect(setConsentMock).toHaveBeenCalledWith(false);
    expect(screen.queryByRole('region')).toBeNull();
  });

  it('points at the privacy policy in the active locale', () => {
    consentStatusMock.mockReturnValue('pending');
    useLocaleMock.mockReturnValue({ language: 'de', setLanguage: vi.fn(), supported: ['de'] });
    renderBanner();

    expect(screen.getByText(i18n.t('consent.learnMore', { ns: 'common' }))).toHaveAttribute(
      'href',
      '/de/privacy',
    );
  });
});
