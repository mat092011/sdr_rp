import { jsx as _jsx } from "react/jsx-runtime";
import { createContext, useContext, useState, useCallback } from 'react';
const SidebarContext = createContext(null);
export function SidebarProvider({ children }) {
    const [collapsed, setCollapsed] = useState(() => localStorage.getItem('sidebar_collapsed') === 'true');
    const toggle = useCallback(() => {
        setCollapsed((v) => {
            localStorage.setItem('sidebar_collapsed', String(!v));
            return !v;
        });
    }, []);
    return (_jsx(SidebarContext.Provider, { value: { collapsed, toggle }, children: children }));
}
export function useSidebar() {
    const ctx = useContext(SidebarContext);
    if (!ctx)
        throw new Error('useSidebar must be used within SidebarProvider');
    return ctx;
}
