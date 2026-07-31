import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, act, fireEvent } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, useLocation } from 'react-router-dom';
import type { ReactNode } from 'react';

const { getMeMock, updateMeMock, useAuthMock } = vi.hoisted(() => ({
  getMeMock: vi.fn(),
  updateMeMock: vi.fn(),
  useAuthMock: vi.fn(),
}));

vi.mock('../api/gateway', () => ({
  userApi: { getMe: getMeMock, updateMe: updateMeMock },
}));

vi.mock('../contexts/AuthContext', () => ({
  useAuth: useAuthMock,
}));

import { useLocale } from '../contexts/LocaleContext';
import { LocaleProvider } from '../contexts/LocaleProvider';
import { LOCAL_STORAGE_KEY } from '../i18n';
import i18n from '../i18n';

function Consumer() {
  const { language, setLanguage } = useLocale();
  return (
    <div>
      <span data-testid="lang">{language}</span>
      <button data-testid="set-ru" onClick={() => setLanguage('ru')}>ru</button>
      <button data-testid="set-uk" onClick={() => setLanguage('uk')}>uk</button>
    </div>
  );
}

function makeClient() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0, staleTime: Infinity } },
  });
}

function LocationProbe() {
  const location = useLocation();
  return <span data-testid="path">{location.pathname}</span>;
}

// Marketing paths derive the language from the URL, so the preference-reconciliation
// cases run on an app route where the stored value is still what decides.
function Wrapper({
  children,
  client,
  path = '/dashboard',
}: {
  children: ReactNode;
  client: QueryClient;
  path?: string;
}) {
  return (
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <LocaleProvider>
          {children}
          <LocationProbe />
        </LocaleProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

beforeEach(async () => {
  getMeMock.mockReset();
  updateMeMock.mockReset();
  useAuthMock.mockReset();
  window.localStorage.clear();
  await i18n.changeLanguage('en');
});

afterEach(async () => {
  await i18n.changeLanguage('en');
});

describe('LocaleContext', () => {
  it('reads stored language from localStorage and applies it on mount', async () => {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, 'ru');
    useAuthMock.mockReturnValue({ session: null });
    const client = makeClient();
    render(
      <Wrapper client={client}>
        <Consumer />
      </Wrapper>,
    );
    await waitFor(() => expect(screen.getByTestId('lang').textContent).toBe('ru'));
    expect(getMeMock).not.toHaveBeenCalled();
  });

  it('reconciles with DB language when a session exists (DB wins)', async () => {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, 'en');
    useAuthMock.mockReturnValue({ session: { user: { id: 'u1' } } });
    getMeMock.mockResolvedValue({
      id: 'u1', email: 'a@b.c', role: 'user', tenantId: 't1',
      fullName: null, aboutMe: null, language: 'uk', createdAt: null,
    });
    const client = makeClient();
    render(
      <Wrapper client={client}>
        <Consumer />
      </Wrapper>,
    );

    await waitFor(() => expect(screen.getByTestId('lang').textContent).toBe('uk'));
    expect(window.localStorage.getItem(LOCAL_STORAGE_KEY)).toBe('uk');
  });

  it('setLanguage writes to localStorage and calls PATCH when session exists', async () => {
    useAuthMock.mockReturnValue({ session: { user: { id: 'u1' } } });
    getMeMock.mockResolvedValue({
      id: 'u1', email: 'a@b.c', role: 'user', tenantId: 't1',
      fullName: null, aboutMe: null, language: 'en', createdAt: null,
    });
    updateMeMock.mockResolvedValue({
      id: 'u1', email: 'a@b.c', role: 'user', tenantId: 't1',
      fullName: null, aboutMe: null, language: 'ru', createdAt: null,
    });

    let capturedSet: ((lang: 'en' | 'de' | 'ru' | 'uk') => void) | null = null;
    function Capture() {
      const { setLanguage } = useLocale();
      capturedSet = setLanguage;
      return null;
    }

    const client = makeClient();
    render(
      <Wrapper client={client}>
        <Capture />
      </Wrapper>,
    );

    await waitFor(() => expect(getMeMock).toHaveBeenCalled());
    await waitFor(() => expect(capturedSet).not.toBeNull());

    await act(async () => {
      capturedSet?.('ru');
    });

    await waitFor(() => {
      expect(window.localStorage.getItem(LOCAL_STORAGE_KEY)).toBe('ru');
      expect(updateMeMock).toHaveBeenCalledWith({ language: 'ru' });
    });
  });

  it('setLanguage works for unauthenticated users (no PATCH)', async () => {
    useAuthMock.mockReturnValue({ session: null });
    const client = makeClient();
    render(
      <Wrapper client={client}>
        <Consumer />
      </Wrapper>,
    );

    await waitFor(() => expect(screen.getByTestId('lang')).toBeTruthy());

    await act(async () => {
      fireEvent.click(screen.getByTestId('set-uk'));
    });

    await waitFor(() => expect(screen.getByTestId('lang').textContent).toBe('uk'));
    expect(window.localStorage.getItem(LOCAL_STORAGE_KEY)).toBe('uk');
    expect(updateMeMock).not.toHaveBeenCalled();
  });

  it('takes the language from a locale-prefixed marketing URL, over the stored one', async () => {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, 'ru');
    useAuthMock.mockReturnValue({ session: null });
    const client = makeClient();
    render(
      <Wrapper client={client} path="/de/pricing">
        <Consumer />
      </Wrapper>,
    );

    await waitFor(() => expect(screen.getByTestId('lang').textContent).toBe('de'));
    expect(screen.getByTestId('path').textContent).toBe('/de/pricing');
  });

  it('redirects an unprefixed marketing URL to the preferred locale', async () => {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, 'ru');
    useAuthMock.mockReturnValue({ session: null });
    const client = makeClient();
    render(
      <Wrapper client={client} path="/pricing">
        <Consumer />
      </Wrapper>,
    );

    await waitFor(() => expect(screen.getByTestId('path').textContent).toBe('/ru/pricing'));
    expect(screen.getByTestId('lang').textContent).toBe('ru');
  });

  it('setLanguage navigates to the target locale URL on a marketing page', async () => {
    useAuthMock.mockReturnValue({ session: null });
    const client = makeClient();
    render(
      <Wrapper client={client} path="/pricing">
        <Consumer />
      </Wrapper>,
    );

    await waitFor(() => expect(screen.getByTestId('lang').textContent).toBe('en'));

    await act(async () => {
      fireEvent.click(screen.getByTestId('set-uk'));
    });

    await waitFor(() => expect(screen.getByTestId('path').textContent).toBe('/uk/pricing'));
    expect(screen.getByTestId('lang').textContent).toBe('uk');
  });
});
