import { jsx as _jsx } from "react/jsx-runtime";
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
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
function Wrapper({ children, client }) {
    return _jsx(QueryClientProvider, { client: client, children: children });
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
function clickTab(name) {
    // The first matching button is always the tab; tenant rows may render same-named action buttons.
    const buttons = screen.getAllByRole('button', { name });
    fireEvent.click(buttons[0]);
}
describe('SuperAdminPage dedupe', () => {
    it('does not pre-fetch admin users or admin usage when the page mounts on the Tenants tab', async () => {
        const client = makeClient();
        render(_jsx(Wrapper, { client: client, children: _jsx(SuperAdminPage, {}) }));
        await waitFor(() => expect(listTenantsMock).toHaveBeenCalled());
        expect(listAllUsersMock).not.toHaveBeenCalled();
        expect(getAdminUsageMock).not.toHaveBeenCalled();
    });
    it('fetches the tenants list at most once across Tenants → Users → Tenants → Users cycles (STATIC cache)', async () => {
        const client = makeClient();
        render(_jsx(Wrapper, { client: client, children: _jsx(SuperAdminPage, {}) }));
        await waitFor(() => expect(listTenantsMock).toHaveBeenCalled());
        clickTab('Users');
        await waitFor(() => expect(listAllUsersMock).toHaveBeenCalled());
        clickTab('Tenants');
        clickTab('Users');
        expect(listTenantsMock).toHaveBeenCalledTimes(1);
    });
});
