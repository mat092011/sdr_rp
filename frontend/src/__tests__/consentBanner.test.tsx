import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const { consentStatusMock, setConsentMock, useLocaleMock } = vi.hoisted(() => ({
  consentStatusMock: vi.fn(),
  setConsentMock: vi.fn(),
  useLocaleMock: vi.fn(),
}));

vi.mock('../lib/analytics', () => ({
  consentStatus: consentStatusMock,
  setConsent: setConsentMock,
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
    useLocaleMock.mockReturnValue({ language: 'en', setLanguage: vi.fn(), supported: ['en'] });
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
