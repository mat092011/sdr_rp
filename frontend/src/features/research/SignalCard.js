import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useTranslation } from 'react-i18next';
const STRENGTH_STYLES = {
    strong: {
        color: 'rgba(34, 197, 94, 0.15)',
        border: 'rgba(34, 197, 94, 0.3)',
        text: '#4ade80',
        dot: '#22c55e',
    },
    medium: {
        color: 'rgba(234, 179, 8, 0.15)',
        border: 'rgba(234, 179, 8, 0.3)',
        text: '#fbbf24',
        dot: '#eab308',
    },
    weak: {
        color: 'rgba(239, 68, 68, 0.15)',
        border: 'rgba(239, 68, 68, 0.3)',
        text: '#f87171',
        dot: '#ef4444',
    },
};
const FRAMEWORK_KEYS = {
    A: 'research.signal.frameworkA',
    B: 'research.signal.frameworkB',
    C: 'research.signal.frameworkC',
    D: 'research.signal.frameworkD',
};
export function SignalCard({ signal, onUse }) {
    const { t } = useTranslation();
    const s = STRENGTH_STYLES[signal.strength] ?? STRENGTH_STYLES.medium;
    const strengthLabel = t(`research.signal.${signal.strength}`);
    const frameworkLabel = FRAMEWORK_KEYS[signal.suggestedFramework]
        ? t(FRAMEWORK_KEYS[signal.suggestedFramework])
        : signal.suggestedFramework;
    return (_jsxs("div", { className: "rounded-xl p-4 transition-all", style: {
            background: 'rgba(8, 16, 48, 0.6)',
            border: '1px solid rgba(77, 120, 255, 0.15)',
            backdropFilter: 'blur(16px)',
            WebkitBackdropFilter: 'blur(16px)',
        }, children: [_jsxs("div", { className: "flex items-start justify-between gap-3 mb-2", children: [_jsxs("div", { className: "flex items-center gap-2 flex-wrap", children: [_jsx("span", { className: "inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium capitalize text-[#85a8ff]", style: { background: 'rgba(77, 120, 255, 0.1)', border: '1px solid rgba(77, 120, 255, 0.2)' }, children: signal.type.replace(/_/g, ' ') }), _jsxs("span", { className: "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium", style: { background: s.color, border: `1px solid ${s.border}`, color: s.text }, children: [_jsx("span", { className: "w-1.5 h-1.5 rounded-full flex-shrink-0", style: { background: s.dot } }), strengthLabel] })] }), onUse && (_jsx("button", { onClick: () => onUse(signal), className: "flex-shrink-0 text-xs font-medium px-3 py-1.5 text-white rounded-lg transition-all", style: {
                            background: 'linear-gradient(135deg, #0033e6, #00b4ff)',
                            boxShadow: '0 2px 10px rgba(0, 51, 230, 0.3)',
                        }, children: t('research.signal.useInGenerate') }))] }), _jsx("p", { className: "text-sm text-[#b9cdff] leading-relaxed mb-3", children: signal.summary }), _jsxs("div", { className: "flex items-center justify-between", children: [_jsx("p", { className: "text-xs text-[#4d78ff] italic", children: signal.relevance }), _jsx("span", { className: "text-xs text-[#85a8ff] font-medium", children: t('research.signal.framework', { id: signal.suggestedFramework, label: frameworkLabel }) })] })] }));
}
