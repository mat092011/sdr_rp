import { jsxs as _jsxs, jsx as _jsx } from "react/jsx-runtime";
export function TalkRatioBar({ ratio }) {
    const repPct = Math.round(ratio);
    const prospectPct = 100 - repPct;
    const isGood = repPct <= 50;
    return (_jsxs("div", { children: [_jsxs("div", { className: "flex items-center justify-between text-xs font-medium text-gray-500 mb-1", children: [_jsxs("span", { children: ["You (", repPct, "%)"] }), _jsxs("span", { children: ["Prospect (", prospectPct, "%)"] })] }), _jsxs("div", { className: "h-3 rounded-full overflow-hidden flex", children: [_jsx("div", { className: `h-full transition-all duration-700 ${isGood ? 'bg-blue-500' : 'bg-orange-400'}`, style: { width: `${repPct}%` } }), _jsx("div", { className: "h-full bg-gray-200 flex-1" })] }), _jsx("p", { className: "text-xs text-gray-500 mt-1", children: isGood ? 'Good talk ratio — you are listening well.' : 'You are talking too much. Aim for under 50%.' })] }));
}
