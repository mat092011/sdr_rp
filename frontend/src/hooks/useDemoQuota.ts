import { useQuery } from '@tanstack/react-query';
import { demoApi } from '../api/gateway';
import { qk } from '../api/queryKeys';
import { USER_CONTENT_QUERY } from '../api/queryDefaults';
import { useTenant } from '../contexts/TenantContext';

type Feature = 'calls' | 'emails' | 'researches';

/**
 * The usage figure a demo pill should actually show.
 *
 * On the self-serve demo tenant the per-day, per-tenant numbers behind
 * `/usage/summary` are meaningless: the tenant is shared, so the count is about
 * everybody, and its daily ceiling was raised to 100 000 precisely so it would
 * never bind. The real cap is this one — per user, for life.
 *
 * Returns null for every other tenant, so a caller keeps its existing behaviour
 * with one `??`.
 */
export function useDemoQuota(feature: Feature): { used: number; limit: number } | null {
  const { tenant } = useTenant();
  const selfServe = tenant?.settings?.selfServeDemo === true;

  const { data } = useQuery({
    queryKey: qk.demoQuota,
    queryFn: () => demoApi.quota(),
    enabled: selfServe,
    // The number changes only when this user spends some of it, and every route
    // that spends it invalidates on success. Refetching on mount keeps the pill
    // honest after a call that ended on another screen.
    ...USER_CONTENT_QUERY,
    refetchOnMount: 'always',
  });

  if (!data?.selfServeDemo) return null;
  return { used: data.used[feature], limit: data.granted[feature] };
}
