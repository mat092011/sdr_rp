import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
export function AssistantMessage({ content }) {
    // Render simple markdown-like formatting for the final summary
    const lines = content.split('\n');
    return (_jsxs("div", { className: "flex gap-3", children: [_jsx("div", { style: { background: 'linear-gradient(135deg, #0033e6, #00b4ff)', flexShrink: 0 }, className: "w-7 h-7 rounded-lg flex items-center justify-center mt-0.5", children: _jsx("svg", { className: "w-4 h-4 text-white", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: _jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M13 10V3L4 14h7v7l9-11h-7z" }) }) }), _jsx("div", { style: { background: 'rgba(77,120,255,0.08)', border: '1px solid rgba(77,120,255,0.15)' }, className: "flex-1 rounded-xl px-4 py-3 text-sm text-[#d0dcff] leading-relaxed", children: lines.map((line, i) => {
                    if (line.startsWith('## '))
                        return _jsx("p", { className: "font-bold text-[#f0f4ff] mt-3 mb-1 first:mt-0", children: line.slice(3) }, i);
                    if (line.startsWith('# '))
                        return _jsx("p", { className: "font-bold text-[#f0f4ff] text-base mt-3 mb-1 first:mt-0", children: line.slice(2) }, i);
                    if (line.startsWith('- ') || line.startsWith('* '))
                        return _jsx("p", { className: "pl-3 before:content-['\u2022'] before:mr-2 before:text-[#4d78ff]", children: line.slice(2) }, i);
                    if (line.startsWith('**') && line.endsWith('**'))
                        return _jsx("p", { className: "font-semibold text-[#f0f4ff]", children: line.slice(2, -2) }, i);
                    if (line === '')
                        return _jsx("div", { className: "h-2" }, i);
                    return _jsx("p", { children: line }, i);
                }) })] }));
}
