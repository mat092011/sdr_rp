import { describe, it, expect } from 'vitest';
import { keepPreviousData } from '@tanstack/react-query';
import { STATIC_QUERY, USER_CONTENT_QUERY, ADMIN_LIVE_QUERY, } from '../api/queryDefaults';
describe('queryDefaults', () => {
    describe('STATIC_QUERY', () => {
        it('uses a long staleTime and disables focus refetch', () => {
            expect(STATIC_QUERY.staleTime).toBe(5 * 60000);
            expect(STATIC_QUERY.gcTime).toBe(30 * 60000);
            expect(STATIC_QUERY.refetchOnWindowFocus).toBe(false);
        });
    });
    describe('USER_CONTENT_QUERY', () => {
        it('uses a 60s staleTime, no focus refetch, and keepPreviousData', () => {
            expect(USER_CONTENT_QUERY.staleTime).toBe(60000);
            expect(USER_CONTENT_QUERY.refetchOnWindowFocus).toBe(false);
            expect(USER_CONTENT_QUERY.placeholderData).toBe(keepPreviousData);
        });
    });
    describe('ADMIN_LIVE_QUERY', () => {
        it('treats data as immediately stale to enable SWR semantics', () => {
            expect(ADMIN_LIVE_QUERY.staleTime).toBe(0);
        });
        it('enables window-focus and always-mount refetch so admin views stay current', () => {
            expect(ADMIN_LIVE_QUERY.refetchOnWindowFocus).toBe(true);
            expect(ADMIN_LIVE_QUERY.refetchOnMount).toBe('always');
        });
        it('uses keepPreviousData so cached rows render while revalidation runs', () => {
            expect(ADMIN_LIVE_QUERY.placeholderData).toBe(keepPreviousData);
        });
    });
});
