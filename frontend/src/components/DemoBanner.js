import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useTenant } from '../contexts/TenantContext';
export function DemoBanner() {
    const { tenant, isDemo } = useTenant();
    if (!isDemo)
        return null;
    const daysLeft = tenant?.demoExpiresAt
        ? Math.max(0, Math.ceil((new Date(tenant.demoExpiresAt).getTime() - Date.now()) / (1000 * 60 * 60 * 24)))
        : null;
    return (_jsxs("div", { className: "bg-amber-50 border-b border-amber-200 px-4 py-2 flex items-center justify-between text-sm", children: [_jsxs("div", { className: "flex items-center gap-2", children: [_jsx("span", { className: "inline-flex items-center px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-medium text-xs", children: "DEMO MODE" }), _jsx("span", { className: "text-amber-700", children: daysLeft !== null
                            ? daysLeft > 0
                                ? `Your demo expires in ${daysLeft} day${daysLeft !== 1 ? 's' : ''}`
                                : 'Your demo has expired'
                            : 'You are in demo mode with limited usage' })] }), _jsx("a", { href: "mailto:sales@sdrplatform.com?subject=Upgrade%20from%20Demo", className: "text-amber-800 font-semibold hover:underline", children: "Upgrade \u2192" })] }));
}
