import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
const STRENGTH_STYLES = {
    strong: {
        color: 'rgba(34, 197, 94, 0.15)',
        border: 'rgba(34, 197, 94, 0.3)',
        text: '#4ade80',
        dot: '#22c55e',
        label: 'Strong',
    },
    medium: {
        color: 'rgba(234, 179, 8, 0.15)',
        border: 'rgba(234, 179, 8, 0.3)',
        text: '#fbbf24',
        dot: '#eab308',
        label: 'Medium',
    },
    weak: {
        color: 'rgba(239, 68, 68, 0.15)',
        border: 'rgba(239, 68, 68, 0.3)',
        text: '#f87171',
        dot: '#ef4444',
        label: 'Weak',
    },
};
const FRAMEWORK_LABELS = {
    A: 'Direct Insight',
    B: 'Problem-Agitate-Solve',
    C: 'Social Proof',
    D: '5-Touch Sequence',
};
export function SignalCard({ signal, onUse }) {
    const s = STRENGTH_STYLES[signal.strength] ?? STRENGTH_STYLES.medium;
    return (_jsxs("div", { className: "rounded-xl p-4 transition-all", style: {
            background: 'var(--bg-panel)',
            border: '1px solid rgba(77, 120, 255, 0.15)',
            backdropFilter: 'blur(16px)',
            WebkitBackdropFilter: 'blur(16px)',
        }, children: [_jsxs("div", { className: "flex items-start justify-between gap-3 mb-2", children: [_jsxs("div", { className: "flex items-center gap-2 flex-wrap", children: [_jsx("span", { className: "inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium capitalize text-theme-secondary", style: { background: 'rgba(77, 120, 255, 0.1)', border: '1px solid rgba(77, 120, 255, 0.2)' }, children: signal.type.replace(/_/g, ' ') }), _jsxs("span", { className: "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium", style: { background: s.color, border: `1px solid ${s.border}`, color: s.text }, children: [_jsx("span", { className: "w-1.5 h-1.5 rounded-full flex-shrink-0", style: { background: s.dot } }), s.label] })] }), onUse && (_jsx("button", { onClick: () => onUse(signal), className: "flex-shrink-0 text-xs font-medium px-3 py-1.5 text-white rounded-lg transition-all", style: {
                            background: 'linear-gradient(135deg, #0033e6, #00b4ff)',
                            boxShadow: '0 2px 10px rgba(0, 51, 230, 0.3)',
                        }, children: "Use in Generate" }))] }), _jsx("p", { className: "text-sm text-theme-secondary leading-relaxed mb-3", children: signal.summary }), _jsxs("div", { className: "flex items-center justify-between", children: [_jsx("p", { className: "text-xs text-brand-400 dark:text-brand-400 italic", children: signal.relevance }), _jsxs("span", { className: "text-xs text-theme-secondary font-medium", children: ["Framework ", signal.suggestedFramework, " \u2014 ", FRAMEWORK_LABELS[signal.suggestedFramework]] })] })] }));
}
