import { jsx as _jsx } from "react/jsx-runtime";
export function UserMessage({ content }) {
    return (_jsx("div", { className: "flex gap-3 justify-end", children: _jsx("div", { style: { background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.08)' }, className: "max-w-[75%] rounded-xl px-4 py-3 text-sm text-[#f0f4ff]", children: content }) }));
}
