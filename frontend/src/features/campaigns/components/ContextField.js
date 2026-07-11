import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
export function ContextField({ label, value, onChange, }) {
    return (_jsxs("div", { children: [_jsx("label", { className: "text-xs font-medium text-[#85a8ff] uppercase tracking-wide block mb-1", children: label }), _jsx("textarea", { value: value, onChange: (e) => onChange(e.target.value), rows: 2, style: { background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(77,120,255,0.18)' }, className: "w-full rounded-lg px-3 py-2 text-sm text-[#f0f4ff] resize-none outline-none focus:border-[rgba(77,120,255,0.45)] transition-colors" })] }));
}
