import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
export function PillarBar({ label, score }) {
    const pct = Math.round(score * 10);
    const color = score >= 7 ? '#4ade80' : score >= 5 ? '#fbbf24' : '#f87171';
    return (_jsxs("div", { className: "space-y-1", children: [_jsxs("div", { className: "flex justify-between text-xs", children: [_jsx("span", { className: "text-[#85a8ff]", children: label }), _jsx("span", { className: "text-[#f0f4ff] font-medium", children: score.toFixed(1) })] }), _jsx("div", { className: "h-1.5 rounded-full overflow-hidden", style: { background: 'rgba(77,120,255,0.15)' }, children: _jsx("div", { className: "h-full rounded-full", style: { width: `${pct}%`, background: color } }) })] }));
}
