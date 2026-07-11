import { jsxs as _jsxs } from "react/jsx-runtime";
export function WarmthDot({ score }) {
    const color = score >= 7 ? '#4ade80' : score >= 4 ? '#fbbf24' : '#f87171';
    return (_jsxs("span", { className: "text-xs font-semibold", style: { color }, children: [Number(score).toFixed(1), "/10"] }));
}
