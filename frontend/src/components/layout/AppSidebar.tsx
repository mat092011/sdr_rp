import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../contexts/AuthContext';
import { useTenant } from '../../contexts/TenantContext';
import { useSidebar } from '../../contexts/SidebarContext';
import { useMode } from '../../contexts/ModeContext';
import { ScrollArea } from '../ui/base';
import { DEMO_BANNER_HEIGHT } from '../DemoBanner';
import { APP_HEADER_HEIGHT } from './chrome';
import { SidebarTree } from './SidebarTree';
import { TREE } from './tree';
import { SidebarAccountMenu } from './SidebarAccountMenu';
import { MobileSidebar } from './MobileSidebar';
import { hidesChrome } from './chrome';

export { SIDEBAR_WIDTH, SIDEBAR_RAIL_WIDTH } from './chrome';
import { SIDEBAR_WIDTH, SIDEBAR_RAIL_WIDTH } from './chrome';

/**
 * The desktop sidebar (§2.3): a mode-driven tree over a scroll region, with the
 * account row pinned at the foot and a rail it collapses to.
 *
 * Collapsed, the tree is deliberately unreachable and there is **no hover
 * flyout** (decision 4) — a flyout is a third positioning-and-focus behaviour to
 * build and test for a small gain. Clicking a rail icon expands the sidebar
 * instead, which is the same gesture with none of that machinery.
 *
 * The mobile drawer is a sibling rather than this component in a different
 * shape, because it is a modal surface and this one is not.
 */
export function AppSidebar() {
  const { t } = useTranslation('common');
  const { user } = useAuth();
  const { isDemo } = useTenant();
  const { collapsed, toggle, expand } = useSidebar();
  const location = useLocation();

  if (!user || hidesChrome(location.pathname)) return null;

  const top = isDemo ? APP_HEADER_HEIGHT + DEMO_BANNER_HEIGHT : APP_HEADER_HEIGHT;

  return (
    <>
      <aside
        aria-label={t('sidebar.navLabel')}
        // impeccable-disable-next-line layout-transition: the width IS what moves
        // Animating width does cost a layout pass per frame, and the rule is right
        // about that. A transform cannot replace it here: `main`'s padding-left
        // tracks this same width, so sliding the panel with a transform would
        // leave the content either overlapped or reflowing a beat behind it. One
        // layout pass on a 200ms collapse is the cheaper of the two.
        className="fixed bottom-0 left-0 z-30 hidden flex-col border-r border-brand-border bg-surface-page transition-[width] duration-200 md:flex"
        style={{ top, width: collapsed ? SIDEBAR_RAIL_WIDTH : SIDEBAR_WIDTH }}
      >
        <ScrollArea className="min-h-0 flex-1">
          <div className={collapsed ? 'px-1 py-3' : 'px-2 py-3'}>
            {collapsed ? <CollapsedRail onPick={expand} /> : <SidebarTree />}
          </div>
        </ScrollArea>

        <div className={`border-t border-brand-border py-2 ${collapsed ? 'px-1' : 'px-2'}`}>
          <SidebarAccountMenu collapsed={collapsed} />
          <button
            onClick={toggle}
            aria-label={collapsed ? t('sidebar.expand') : t('sidebar.collapseHint')}
            className={[
              'mt-1 flex w-full items-center gap-2.5 rounded-control py-2 text-label',
              'text-content-muted transition-colors hover:bg-brand-surface hover:text-content-primary',
              collapsed ? 'justify-center px-1' : 'px-2',
            ].join(' ')}
          >
            <svg
              className={`size-4 shrink-0 transition-transform duration-200 ${collapsed ? 'rotate-180' : ''}`}
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              aria-hidden="true"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M11 19l-7-7 7-7m8 14l-7-7 7-7" />
            </svg>
            {!collapsed && <span className="truncate">{t('sidebar.collapse')}</span>}
          </button>
        </div>
      </aside>

      <MobileSidebar />
    </>
  );
}

/**
 * The collapsed rail: one icon per row of the current mode's tree.
 *
 * A button rather than a link even for rows that have a destination, because
 * what it does is *expand* — you clicked an icon to find out what is under it,
 * and navigating instead would answer a question you did not ask. The tree that
 * appears is one keystroke from where the pointer already is.
 */
function CollapsedRail({ onPick }: { onPick: () => void }) {
  const { t } = useTranslation('common');
  const { mode } = useMode();

  return (
    <div className="flex flex-col gap-0.5">
      {TREE[mode].map((row) => (
        <button
          key={row.key}
          onClick={onPick}
          title={t(`sidebar.${row.label}`)}
          aria-label={t('sidebar.expandTo', { feature: t(`sidebar.${row.label}`) })}
          className="flex items-center justify-center rounded-control p-2 text-content-secondary transition-colors hover:bg-brand-surface hover:text-content-primary"
        >
          {row.icon}
        </button>
      ))}
    </div>
  );
}
