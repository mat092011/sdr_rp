import { useState, useCallback } from 'react';
import type { ReactNode } from 'react';
import { SidebarContext } from './SidebarContext';

export function SidebarProvider({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(() =>
    // No storage during the landing-page prerender; the sidebar is hidden on those
    // pages anyway, so the default never reaches the markup.
    typeof localStorage === 'undefined'
      ? false
      : localStorage.getItem('sidebar_collapsed') === 'true'
  );
  const [mobileOpen, setMobileOpen] = useState(false);

  const toggle = useCallback(() => {
    setCollapsed((v) => {
      localStorage.setItem('sidebar_collapsed', String(!v));
      return !v;
    });
  }, []);

  const expand = useCallback(() => {
    localStorage.setItem('sidebar_collapsed', 'false');
    setCollapsed(false);
  }, []);

  const openMobile = useCallback(() => setMobileOpen(true), []);
  const closeMobile = useCallback(() => setMobileOpen(false), []);
  const toggleMobile = useCallback(() => setMobileOpen((v) => !v), []);

  return (
    <SidebarContext.Provider value={{ collapsed, toggle, expand, mobileOpen, openMobile, closeMobile, toggleMobile }}>
      {children}
    </SidebarContext.Provider>
  );
}
