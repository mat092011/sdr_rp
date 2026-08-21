import type { ReactNode } from 'react';
import type { Mode } from './chrome';
import type { RecentFeature } from './useSidebarRecents';

/**
 * What each mode's sidebar contains (§2.3).
 *
 * Its own module so `SidebarTree` and the collapsed rail read the same list, and
 * so the reachability test can assert over it — "every existing route reachable
 * through the new navigation" is an exit criterion, and it is checkable only if
 * the navigation is data rather than markup. Keeping it out of the component
 * files also keeps them exporting components alone, which is what react-refresh
 * needs to hot-reload them.
 */
export interface TreeRow {
  key: string;
  /** i18n key under `common:sidebar`. */
  label: string;
  icon: ReactNode;
  /** Where the row label goes — "the feature". */
  to: string;
  /** Which list expands under it. Absent = a plain row with no disclosure. */
  feature?: RecentFeature;
  /**
   * Match the path exactly when deciding "active". Needed only where one row's
   * target is a prefix of another screen: `/generate/history` must not light up
   * the Generate row, while `/campaigns/:id` should light up Campaigns.
   */
  exact?: boolean;
  /**
   * The trailing ↗, "open the full list on the main screen" (§2.3).
   *
   * Only present where the feature and its list are actually different screens,
   * which today is Generate alone: `/campaigns`, `/research` and `/reports` are
   * each already the full list, and an arrow pointing at the row's own target is
   * a second control that does nothing. Phases 5 and 8 add list screens; the
   * arrow appears for a row the day its `viewAllTo` does.
   */
  viewAllTo?: string;
}

const icon = (d: string) => (
  <svg className="size-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d={d} />
  </svg>
);

const ICONS = {
  newCall: icon('M12 5v14m-7-7h14'),
  calls: icon('M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z'),
  generate: icon('M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z'),
  campaigns: icon('M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z'),
  research: icon('M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z'),
};

export const TREE: Record<Mode, TreeRow[]> = {
  train: [
    { key: 'newCall', label: 'newCall', icon: ICONS.newCall, to: '/train' },
    { key: 'calls', label: 'calls', icon: ICONS.calls, to: '/reports', feature: 'calls' },
  ],
  agent: [
    { key: 'generate', label: 'generate', icon: ICONS.generate, to: '/generate', feature: 'emails', viewAllTo: '/generate/history', exact: true },
    { key: 'campaigns', label: 'campaigns', icon: ICONS.campaigns, to: '/campaigns', feature: 'campaigns' },
    { key: 'research', label: 'research', icon: ICONS.research, to: '/research', feature: 'research' },
  ],
};

/**
 * How every app route that is *not* a tree row is reached.
 *
 * The exit criterion is "every existing route reachable through the new
 * navigation", and the honest way to check it is to require an answer for each
 * route rather than to allow exceptions. A route added to the router without an
 * entry here fails `shellNavigation.test.tsx`, which is the point: that is
 * exactly how a screen becomes unreachable.
 *
 * - `logo` — the wordmark, which is how the mode-neutral dashboard is reached (§2.2)
 * - `accountMenu` — the account row at the foot of the sidebar (C3)
 * - `treeItem` — an entry inside a row's recent-items dropdown, not a row itself
 * - `inScreen` — deliberately has no chrome affordance; you arrive from a screen
 * - `redirect` — never renders anything; it forwards
 */
export const CHROME_ROUTES: Record<
  string,
  'logo' | 'accountMenu' | 'treeItem' | 'inScreen' | 'redirect'
> = {
  '/dashboard': 'logo',
  '/profile': 'accountMenu',
  '/admin': 'accountMenu',
  '/superadmin': 'accountMenu',
  '/report/:id': 'treeItem',
  '/campaigns/:id': 'treeItem',
  '/generate/history': 'treeItem',
  // You open a campaign, then start its chat from inside it. A sidebar entry
  // would be a second way to reach a screen that only makes sense in context.
  '/campaigns/:id/chat': 'inScreen',
  // The post-call hand-off: reached from the Train completed screen, carrying
  // the session in `location.state`. It has no URL of its own to link to —
  // that is what `/report/:id` exists for.
  '/report': 'inScreen',
  '/sequences': 'redirect',
};
