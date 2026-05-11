import { keepPreviousData } from '@tanstack/react-query';

// Rarely-changing reference data (tenant list, train prompt globals, AI key status).
// Long stale window; no background refetch.
export const STATIC_QUERY = {
  staleTime: 5 * 60_000,
  gcTime: 30 * 60_000,
  refetchOnWindowFocus: false,
} as const;

// User-facing content (campaigns, reports, dashboard usage).
// Modest stale window; keeps old data visible during pagination/refetch.
export const USER_CONTENT_QUERY = {
  staleTime: 60_000,
  gcTime: 5 * 60_000,
  refetchOnWindowFocus: false,
  placeholderData: keepPreviousData,
} as const;

// Admin live panels (Users, Usage, Tenant Users). Stale-while-revalidate:
// the cache renders instantly while a background fetch revalidates the data.
export const ADMIN_LIVE_QUERY = {
  staleTime: 0,
  gcTime: 10 * 60_000,
  refetchOnWindowFocus: true,
  refetchOnMount: 'always',
  placeholderData: keepPreviousData,
} as const;
