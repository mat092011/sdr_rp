import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { SignalCard } from './SignalCard';
import { aiApi, usageApi } from '../../api/gateway';
import { useTenant } from '../../contexts/TenantContext';
const CARD_STYLE = {
    background: 'var(--bg-panel)',
    border: '1px solid rgba(77, 120, 255, 0.15)',
    backdropFilter: 'blur(16px)',
    WebkitBackdropFilter: 'blur(16px)',
};
const INPUT_STYLE = {
    background: 'rgba(3, 11, 26, 0.7)',
    border: '1px solid rgba(77, 120, 255, 0.3)',
    color: 'var(--text-primary)',
};
export function ResearchPage() {
    const { tenant, isDemo } = useTenant();
    const navigate = useNavigate();
    const [company, setCompany] = useState('');
    const [prospectUrl, setProspectUrl] = useState('');
    const [result, setResult] = useState(null);
    const { data: usageSummary } = useQuery({
        queryKey: ['usage-summary'],
        queryFn: () => usageApi.getSummary(),
        enabled: isDemo,
    });
    const researchesUsedToday = usageSummary?.today?.signalsResearched ?? 0;
    const demoResearchLimit = tenant?.demoLimits?.researchesPerDay ?? 5;
    const researchMutation = useMutation({
        mutationFn: () => aiApi.research({
            company,
            prospectUrl: prospectUrl || undefined,
        }),
        onSuccess: (data) => {
            setResult(data.data);
        },
    });
    const handleSubmit = (e) => {
        e.preventDefault();
        setResult(null);
        researchMutation.mutate();
    };
    const handleUseSignal = (signal) => {
        navigate('/generate', { state: { signal } });
    };
    return (_jsxs("div", { className: "max-w-4xl mx-auto px-4 py-8", children: [_jsxs("div", { className: "mb-6 flex items-start justify-between", children: [_jsxs("div", { children: [_jsx("h1", { className: "text-2xl font-bold text-theme-text", children: "Prospect Research" }), _jsx("p", { className: "text-sm text-theme-secondary mt-1", children: "Surface buying signals and outreach angles for any company." })] }), isDemo && (_jsxs("div", { className: "flex-shrink-0 ml-4 text-right", children: [_jsxs("div", { className: `text-sm font-medium px-3 py-1.5 rounded-lg ${researchesUsedToday >= demoResearchLimit ? 'text-red-300' : 'text-amber-300'}`, style: {
                                    background: researchesUsedToday >= demoResearchLimit
                                        ? 'rgba(220, 38, 38, 0.15)'
                                        : 'rgba(217, 119, 6, 0.15)',
                                    border: researchesUsedToday >= demoResearchLimit
                                        ? '1px solid rgba(220, 38, 38, 0.3)'
                                        : '1px solid rgba(217, 119, 6, 0.3)',
                                }, children: [researchesUsedToday, "/", demoResearchLimit, " researches used today"] }), _jsx("p", { className: "text-xs text-brand-400 dark:text-brand-400 mt-1", children: "Demo limit" })] }))] }), _jsx("div", { className: "rounded-2xl p-6 mb-6", style: CARD_STYLE, children: _jsxs("form", { onSubmit: handleSubmit, className: "space-y-4", children: [_jsxs("div", { className: "grid grid-cols-1 sm:grid-cols-2 gap-4", children: [_jsxs("div", { children: [_jsxs("label", { className: "block text-xs font-medium text-theme-secondary mb-1", children: ["Company name ", _jsx("span", { className: "text-red-400", children: "*" })] }), _jsx("input", { type: "text", required: true, value: company, onChange: (e) => setCompany(e.target.value), placeholder: "Acme Corp", className: "w-full px-3 py-2.5 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#0033e6] placeholder-[#3a5299]", style: INPUT_STYLE })] }), _jsxs("div", { children: [_jsxs("label", { className: "block text-xs font-medium text-theme-secondary mb-1", children: ["Prospect LinkedIn URL ", _jsx("span", { className: "text-theme-secondary opacity-70 font-normal", children: "(optional)" })] }), _jsx("input", { type: "url", value: prospectUrl, onChange: (e) => setProspectUrl(e.target.value), placeholder: "https://linkedin.com/in/...", className: "w-full px-3 py-2.5 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#0033e6] placeholder-[#3a5299]", style: INPUT_STYLE })] })] }), researchMutation.error && (_jsx("div", { className: "rounded-lg px-3 py-2 text-sm text-red-300", style: { background: 'rgba(220, 38, 38, 0.1)', border: '1px solid rgba(220, 38, 38, 0.25)' }, children: researchMutation.error.message })), _jsx("button", { type: "submit", disabled: researchMutation.isPending || !company.trim(), className: "w-full sm:w-auto px-6 py-2.5 text-white text-sm font-semibold rounded-lg disabled:opacity-50 transition-all flex items-center gap-2", style: {
                                background: 'linear-gradient(135deg, #0033e6, #00b4ff)',
                                boxShadow: '0 4px 16px rgba(0, 51, 230, 0.3)',
                            }, children: researchMutation.isPending ? (_jsxs(_Fragment, { children: [_jsx("div", { className: "w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" }), "Researching..."] })) : (_jsxs(_Fragment, { children: [_jsx("svg", { className: "w-4 h-4", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: _jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" }) }), "Research Company"] })) })] }) }), researchMutation.isPending && (_jsxs("div", { className: "space-y-4 animate-pulse", children: [_jsxs("div", { className: "rounded-2xl p-6", style: CARD_STYLE, children: [_jsx("div", { className: "h-4 rounded w-1/3 mb-3", style: { background: 'rgba(77, 120, 255, 0.1)' } }), _jsx("div", { className: "h-3 rounded w-full mb-2", style: { background: 'rgba(77, 120, 255, 0.08)' } }), _jsx("div", { className: "h-3 rounded w-4/5", style: { background: 'rgba(77, 120, 255, 0.08)' } })] }), [1, 2, 3].map((i) => (_jsxs("div", { className: "rounded-xl p-4", style: CARD_STYLE, children: [_jsx("div", { className: "h-3 rounded w-1/4 mb-3", style: { background: 'rgba(77, 120, 255, 0.1)' } }), _jsx("div", { className: "h-3 rounded w-full mb-2", style: { background: 'rgba(77, 120, 255, 0.08)' } }), _jsx("div", { className: "h-3 rounded w-3/4", style: { background: 'rgba(77, 120, 255, 0.08)' } })] }, i)))] })), result && !researchMutation.isPending && (_jsxs("div", { className: "space-y-4", children: [_jsxs("div", { className: "rounded-2xl p-6", style: CARD_STYLE, children: [_jsx("div", { className: "flex items-center gap-2 mb-3", children: _jsx("h2", { className: "text-lg font-semibold text-theme-text", children: result.company }) }), _jsx("p", { className: "text-sm text-theme-secondary leading-relaxed mb-3", children: result.companyOverview }), result.outreachAngle && (_jsxs("div", { className: "rounded-lg px-3 py-2", style: { background: 'rgba(0, 51, 230, 0.12)', border: '1px solid rgba(0, 51, 230, 0.25)' }, children: [_jsx("p", { className: "text-xs font-semibold text-theme-secondary uppercase tracking-wide mb-1", children: "Recommended angle" }), _jsx("p", { className: "text-sm text-theme-secondary", children: result.outreachAngle })] }))] }), result.signals.length > 0 ? (_jsxs("div", { children: [_jsx("div", { className: "flex items-center justify-between mb-3", children: _jsxs("h3", { className: "text-sm font-semibold text-theme-text", children: [result.signals.length, " buying signal", result.signals.length !== 1 ? 's' : '', " found"] }) }), _jsx("div", { className: "space-y-3", children: result.signals.map((signal, i) => (_jsx(SignalCard, { signal: signal, onUse: handleUseSignal }, i))) })] })) : (_jsx("div", { className: "text-center py-8 text-sm text-brand-400 dark:text-brand-400 rounded-xl", style: CARD_STYLE, children: "No buying signals found for this company." }))] })), !result && !researchMutation.isPending && (_jsxs("div", { className: "rounded-2xl p-12 flex flex-col items-center justify-center text-center gap-2", style: {
                    background: 'rgba(3, 11, 26, 0.4)',
                    border: '1px dashed rgba(77, 120, 255, 0.25)',
                }, children: [_jsx("svg", { className: "w-8 h-8 text-brand-400 dark:text-brand-400", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: _jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 1.5, d: "M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" }) }), _jsx("p", { className: "text-sm text-brand-400 dark:text-brand-400", children: "Enter a company name above to surface buying signals" })] }))] }));
}
