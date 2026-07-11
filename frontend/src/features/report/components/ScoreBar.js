import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
export function ScoreBar({ label, score, feedback }) {
    const pct = Math.round(score * 10);
    const color = score >= 7 ? 'bg-green-500' : score >= 5 ? 'bg-yellow-400' : 'bg-red-400';
    return (_jsxs("div", { className: "space-y-1", children: [_jsxs("div", { className: "flex items-center justify-between text-sm", children: [_jsx("span", { className: "font-medium text-gray-700", children: label }), _jsxs("span", { className: "font-semibold text-gray-900", children: [score.toFixed(1), "/10"] })] }), _jsx("div", { className: "h-2.5 bg-gray-200 rounded-full overflow-hidden", children: _jsx("div", { className: `h-full rounded-full transition-all duration-700 ${color}`, style: { width: `${pct}%` } }) }), _jsx("p", { className: "text-xs text-gray-500 leading-relaxed", children: feedback })] }));
}
