import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Drawer, ScrollArea } from '../ui/base';
import { useSidebar } from '../../contexts/SidebarContext';
import { useMediaQuery, MD_BREAKPOINT } from '../../hooks/useMediaQuery';
import { SidebarTree } from './SidebarTree';
import { SidebarAccountMenu } from './SidebarAccountMenu';

/**
 * The sidebar as a modal drawer, below `md`.
 *
 * Base UI's `Drawer` supplies what the hand-rolled version was doing by hand and
 * not quite doing: Esc, the body scroll lock, `role="dialog"` + `aria-modal`,
 * outside-press dismissal, swipe-to-dismiss — and a focus trap, which the old
 * one had no version of at all, so tabbing out of an open drawer walked into the
 * page behind it while the backdrop said otherwise.
 *
 * Two effects survive, and both are about *this app* rather than about drawers:
 * closing on navigation, and closing when the viewport crosses into desktop
 * where the panel takes over.
 */
export function MobileSidebar() {
  const { t } = useTranslation('common');
  const { mobileOpen, closeMobile } = useSidebar();
  const isDesktop = useMediaQuery(MD_BREAKPOINT);
  const location = useLocation();

  useEffect(() => {
    if (mobileOpen) closeMobile();
    // Route changes only: `closeMobile` and `mobileOpen` would re-close it the
    // instant it opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (isDesktop && mobileOpen) closeMobile();
  }, [isDesktop, mobileOpen, closeMobile]);

  return (
    <Drawer.Root
      open={mobileOpen && !isDesktop}
      onOpenChange={(open) => { if (!open) closeMobile(); }}
      swipeDirection="left"
    >
      <Drawer.Portal>
        <Drawer.Backdrop className="md:hidden" />
        <Drawer.Popup className="w-[17rem] md:hidden">
          <Drawer.Title className="sr-only">{t('sidebar.navLabel')}</Drawer.Title>
          <ScrollArea className="min-h-0 flex-1">
            <div className="px-2 py-3">
              <SidebarTree onNavigate={closeMobile} />
            </div>
          </ScrollArea>
          <div className="border-t border-brand-border px-2 py-2">
            <SidebarAccountMenu />
          </div>
        </Drawer.Popup>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
