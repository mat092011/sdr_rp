import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from 'react';
export function TagsField({ label, tags, onChange, }) {
    const [draft, setDraft] = useState('');
    const addTag = () => {
        const t = draft.trim();
        if (t && !tags.includes(t))
            onChange([...tags, t]);
        setDraft('');
    };
    return (_jsxs("div", { children: [_jsx("label", { className: "text-xs font-medium text-[#85a8ff] uppercase tracking-wide block mb-1", children: label }), _jsx("div", { className: "flex flex-wrap gap-1.5 mb-2", children: tags.map((t) => (_jsxs("span", { style: { background: 'rgba(77,120,255,0.15)', border: '1px solid rgba(77,120,255,0.25)' }, className: "text-xs text-[#85a8ff] px-2 py-0.5 rounded-full flex items-center gap-1", children: [t, _jsx("button", { onClick: () => onChange(tags.filter((x) => x !== t)), "aria-label": `Remove tag ${t}`, title: `Remove tag ${t}`, className: "hover:text-red-400 transition-colors leading-none", children: _jsx("span", { "aria-hidden": "true", children: "\u00D7" }) })] }, t))) }), _jsxs("div", { className: "flex gap-2", children: [_jsx("input", { value: draft, onChange: (e) => setDraft(e.target.value), onKeyDown: (e) => { if (e.key === 'Enter') {
                            e.preventDefault();
                            addTag();
                        } }, placeholder: "Add and press Enter", style: { background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(77,120,255,0.18)' }, className: "flex-1 rounded-lg px-3 py-1.5 text-sm text-[#f0f4ff] placeholder-[#4a6080] outline-none focus:border-[rgba(77,120,255,0.45)] transition-colors" }), _jsx("button", { onClick: addTag, className: "px-3 py-1.5 text-xs text-[#85a8ff] hover:text-[#f0f4ff] border border-[rgba(77,120,255,0.2)] rounded-lg transition-colors", children: "Add" })] })] }));
}
