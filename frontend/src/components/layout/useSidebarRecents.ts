import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { aiApi, campaignApi, reportsApi } from '../../api/gateway';
import { qk } from '../../api/queryKeys';
import { USER_CONTENT_QUERY } from '../../api/queryDefaults';

/** At most ten items per dropdown, newest first (§2.3). */
export const RECENT_LIMIT = 10;

export type RecentFeature = 'calls' | 'emails' | 'campaigns' | 'research';

export interface RecentItem {
  id: string;
  label: string;
  /** Short trailing marker — a grade, a repeat count. Never the only cue. */
  badge?: string;
  to: string;
}

/**
 * One fetcher per row, each normalising its endpoint down to `RecentItem[]` so
 * the row component renders one shape and the hook below needs one `useQuery`
 * rather than one per feature.
 */
const FETCHERS: Record<RecentFeature, (t: TFunction) => Promise<RecentItem[]>> = {
  calls: async (t) => {
    const { data } = await reportsApi.getAll({ page: 1, limit: RECENT_LIMIT });
    return data.map((r) => ({
      id: r.id,
      // `call_reports` stores no prospect company (roadmap §10), so the campaign
      // the call belonged to is the most specific name available, and the call
      // type is what stands in when it belonged to none.
      label: r.campaign?.name ?? t(`train:callTypes.${r.callType}`),
      badge: r.grade || undefined,
      to: `/report/${r.id}`,
    }));
  },

  emails: async (t) => {
    const { items } = await aiApi.generatedEmails({ limit: RECENT_LIMIT });
    return items.map((e) => ({
      id: e.id,
      label:
        [e.prospectName, e.prospectCompany].filter(Boolean).join(' · ') ||
        t('common:sidebar.untitledEmail'),
      to: `/generate/history?id=${e.id}`,
    }));
  },

  campaigns: async () => {
    const all = await campaignApi.list();
    return all.slice(0, RECENT_LIMIT).map((c) => ({
      id: c.id,
      label: c.name,
      to: `/campaigns/${c.id}`,
    }));
  },

  research: async () => {
    const { data } = await aiApi.researchHistoryGrouped({ limit: RECENT_LIMIT });
    return data.map((g) => ({
      id: g.latest.id,
      label: g.company,
      badge: g.runCount > 1 ? String(g.runCount) : undefined,
      to: `/research?runId=${g.latest.id}`,
    }));
  },
};

/**
 * The recent items behind one sidebar row.
 *
 * `enabled` is the point: four lists on every page load would be four requests
 * nobody asked for, on a sidebar where most rows stay shut. Nothing is fetched
 * until a row is actually expanded, and `USER_CONTENT_QUERY` then holds it for
 * a minute so re-expanding costs nothing.
 */
export function useSidebarRecents(feature: RecentFeature, enabled: boolean) {
  const { t } = useTranslation(['common', 'train']);

  const { data, isLoading, isError } = useQuery({
    queryKey: qk.sidebarRecent(feature),
    queryFn: () => FETCHERS[feature](t),
    enabled,
    ...USER_CONTENT_QUERY,
  });

  return { items: data ?? [], isLoading, isError };
}
