import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
// ─── Stat Card ───────────────────────────────────────────────────────────────
export function StatCard({ label, value, color, }) {
    return (_jsxs("div", { className: "rounded-2xl p-5 flex flex-col gap-2", style: {
            background: 'rgba(8,16,48,0.6)',
            border: '1px solid rgba(77,120,255,0.15)',
            backdropFilter: 'blur(16px)',
        }, children: [_jsx("span", { className: "text-xs font-medium uppercase tracking-wide", style: { color: '#85a8ff' }, children: label }), _jsx("span", { className: "text-3xl font-bold", style: { color }, children: value })] }));
}
