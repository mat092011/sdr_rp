import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
export function Section({ title, children }) {
    return (_jsxs("div", { className: "bg-gray-900 border border-gray-700 rounded-xl p-6", children: [_jsx("h2", { className: "text-sm font-semibold text-white mb-4", children: title }), children] }));
}
