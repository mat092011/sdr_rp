import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
const { getMeMock, tenantGetMeMock, useAuthMock } = vi.hoisted(() => ({
    getMeMock: vi.fn(),
    tenantGetMeMock: vi.fn(),
    useAuthMock: vi.fn(),
}));
vi.mock('../api/gateway', () => ({
    tenantApi: { getMe: tenantGetMeMock },
    userApi: { getMe: getMeMock },
}));
vi.mock('../contexts/AuthContext', () => ({
    useAuth: useAuthMock,
}));
import { TenantProvider, useTenant } from '../contexts/TenantContext';
function Consumer({ id }) {
    const { tenant, role, refresh } = useTenant();
    return (_jsxs("div", { children: [_jsx("span", { "data-testid": `${id}-tenant`, children: tenant?.name ?? '—' }), _jsx("span", { "data-testid": `${id}-role`, children: role ?? '—' }), _jsx("button", { "data-testid": `${id}-refresh`, onClick: () => void refresh(), children: "refresh" })] }));
}
function makeClient() {
    return new QueryClient({
        defaultOptions: {
            queries: { retry: false, gcTime: 0, staleTime: Infinity },
        },
    });
}
function Wrapper({ children, client }) {
    return (_jsx(QueryClientProvider, { client: client, children: _jsx(TenantProvider, { children: children }) }));
}
beforeEach(() => {
    getMeMock.mockReset();
    tenantGetMeMock.mockReset();
    useAuthMock.mockReset();
    useAuthMock.mockReturnValue({ session: { user: { id: 'u1' } } });
    getMeMock.mockResolvedValue({ id: 'u1', email: 'a@b.c', role: 'owner', tenantId: 't1', fullName: null, aboutMe: null, createdAt: null });
    tenantGetMeMock.mockResolvedValue({ id: 't1', name: 'Acme', plan: 'pro' });
});
describe('TenantContext (React Query backed)', () => {
    it('fetches /users/me and /tenants/me once even with two consumers', async () => {
        const client = makeClient();
        render(_jsxs(Wrapper, { client: client, children: [_jsx(Consumer, { id: "a" }), _jsx(Consumer, { id: "b" })] }));
        await waitFor(() => {
            expect(screen.getByTestId('a-tenant').textContent).toBe('Acme');
            expect(screen.getByTestId('b-tenant').textContent).toBe('Acme');
        });
        expect(getMeMock).toHaveBeenCalledTimes(1);
        expect(tenantGetMeMock).toHaveBeenCalledTimes(1);
    });
    it('refresh() invalidates both queries and triggers exactly one refetch each', async () => {
        const client = makeClient();
        render(_jsx(Wrapper, { client: client, children: _jsx(Consumer, { id: "a" }) }));
        await waitFor(() => expect(screen.getByTestId('a-role').textContent).toBe('owner'));
        expect(getMeMock).toHaveBeenCalledTimes(1);
        expect(tenantGetMeMock).toHaveBeenCalledTimes(1);
        await act(async () => {
            screen.getByTestId('a-refresh').click();
        });
        await waitFor(() => {
            expect(getMeMock).toHaveBeenCalledTimes(2);
            expect(tenantGetMeMock).toHaveBeenCalledTimes(2);
        });
    });
    it('does not fetch when there is no session', async () => {
        useAuthMock.mockReturnValue({ session: null });
        const client = makeClient();
        render(_jsx(Wrapper, { client: client, children: _jsx(Consumer, { id: "a" }) }));
        await new Promise((r) => setTimeout(r, 20));
        expect(getMeMock).not.toHaveBeenCalled();
        expect(tenantGetMeMock).not.toHaveBeenCalled();
        expect(screen.getByTestId('a-tenant').textContent).toBe('—');
    });
});
