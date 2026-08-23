import { createContext, useContext } from 'react';

export interface SidebarContextValue {
  collapsed: boolean;
  toggle: () => void;
  /** Un-collapse. What a rail icon does instead of opening a hover flyout (§2.3). */
  expand: () => void;
  mobileOpen: boolean;
  openMobile: () => void;
  closeMobile: () => void;
  toggleMobile: () => void;
}

export const SidebarContext = createContext<SidebarContextValue | null>(null);

export function useSidebar() {
  const ctx = useContext(SidebarContext);
  if (!ctx) throw new Error('useSidebar must be used within SidebarProvider');
  return ctx;
}
