import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
export function Field({ label, value }) {
    return (_jsxs("div", { className: "flex flex-col gap-0.5", children: [_jsx("span", { className: "text-xs text-gray-400", children: label }), _jsx("span", { className: "text-sm text-white font-medium", children: value || '—' })] }));
}
