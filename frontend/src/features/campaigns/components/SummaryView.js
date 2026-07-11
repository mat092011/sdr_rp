import { jsx as _jsx } from "react/jsx-runtime";
export function SummaryView({ summary }) {
    const lines = summary.split('\n');
    return (_jsx("div", { className: "space-y-1 text-sm text-[#d0dcff] leading-relaxed", children: lines.map((line, i) => {
            if (line.startsWith('## '))
                return _jsx("p", { className: "font-bold text-[#f0f4ff] text-base mt-4 mb-1 first:mt-0", children: line.slice(3) }, i);
            if (line.startsWith('# '))
                return _jsx("p", { className: "font-bold text-[#f0f4ff] text-lg mt-4 mb-1 first:mt-0", children: line.slice(2) }, i);
            if (line.startsWith('- ') || line.startsWith('* '))
                return _jsx("p", { className: "pl-3 before:content-['\u2022'] before:mr-2 before:text-[#4d78ff]", children: line.slice(2) }, i);
            if (line === '')
                return _jsx("div", { className: "h-1.5" }, i);
            return _jsx("p", { children: line }, i);
        }) }));
}
