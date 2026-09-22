import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';

const { listTenantsMock, listAllUsersMock, getAdminUsageMock } = vi.hoisted(() => ({
  listTenantsMock: vi.fn(),
  listAllUsersMock: vi.fn(),
  getAdminUsageMock: vi.fn(),
}));

vi.mock('../api/gateway', () => ({
  tenantApi: {
    list: listTenantsMock,
    listAllUsers: listAllUsersMock,
  },
  usageApi: {
    getAdminUsage: getAdminUsageMock,
  },
}));

import { SuperAdminPage } from '../features/admin/SuperAdminPage';
import { TenantContext, type TenantContextValue } from '../contexts/TenantContext';

// TenantsTab (rendered by SuperAdminPage) calls useTenant(), so the page must
// sit under a TenantContext. A stub value avoids pulling in TenantProvider's
// auth/data-fetching; these tests only care about React Query fetch dedupe.
const tenantCtx: TenantContextValue = {
  tenant: null,
  role: 'superadmin',
  isLoading: false,
  isDemo: false,
  refresh: async () => {},
};

function Wrapper({ children, client }: { children: ReactNode; client: QueryClient }) {
  return (
    <QueryClientProvider client={client}>
      <TenantContext.Provider value={tenantCtx}>{children}</TenantContext.Provider>
    </QueryClientProvider>
  );
}

function makeClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        gcTime: Infinity,
        staleTime: Infinity,
        refetchOnWindowFocus: false,
        refetchOnMount: false,
      },
    },
  });
}

beforeEach(() => {
  listTenantsMock.mockReset();
  listAllUsersMock.mockReset();
  getAdminUsageMock.mockReset();
  listTenantsMock.mockResolvedValue([
    { id: 't1', name: 'Acme', slug: 'acme', plan: 'pro', isActive: true, aiProvider: 'openai', maxUsers: 10, createdAt: '2024-01-01T00:00:00Z' },
  ]);
  listAllUsersMock.mockResolvedValue([]);
  getAdminUsageMock.mockResolvedValue([]);
});

function clickTab(name: 'Tenants' | 'Users' | 'Usage') {
  // `role: 'tab'` rather than the first same-named button: the strip is a real tablist now, so
  // the role picks the tab out from the action buttons a tenant row may render under the same name.
  fireEvent.click(screen.getByRole('tab', { name }));
}

describe('SuperAdminPage dedupe', () => {
  it('does not pre-fetch admin users or admin usage when the page mounts on the Tenants tab', async () => {
    const client = makeClient();
    render(
      <Wrapper client={client}>
        <SuperAdminPage />
      </Wrapper>,
    );

    await waitFor(() => expect(listTenantsMock).toHaveBeenCalled());
    expect(listAllUsersMock).not.toHaveBeenCalled();
    expect(getAdminUsageMock).not.toHaveBeenCalled();
  });

  it('fetches the tenants list at most once across Tenants → Users → Tenants → Users cycles (STATIC cache)', async () => {
    const client = makeClient();
    render(
      <Wrapper client={client}>
        <SuperAdminPage />
      </Wrapper>,
    );

    await waitFor(() => expect(listTenantsMock).toHaveBeenCalled());

    clickTab('Users');
    await waitFor(() => expect(listAllUsersMock).toHaveBeenCalled());

    clickTab('Tenants');
    clickTab('Users');

    expect(listTenantsMock).toHaveBeenCalledTimes(1);
  });
});
