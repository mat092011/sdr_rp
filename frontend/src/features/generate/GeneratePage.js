import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ProspectForm } from './ProspectForm';
import { EmailDraftPreview } from './EmailDraftPreview';
import { aiApi, usageApi } from '../../api/gateway';
import { useTenant } from '../../contexts/TenantContext';
const CARD_STYLE = {
    background: 'var(--bg-panel)',
    border: '1px solid rgba(77, 120, 255, 0.15)',
    backdropFilter: 'blur(16px)',
    WebkitBackdropFilter: 'blur(16px)',
};
export function GeneratePage() {
    const { tenant, isDemo } = useTenant();
    const location = useLocation();
    const locationState = location.state;
    const [result, setResult] = useState(null);
    const { data: usageSummary } = useQuery({
        queryKey: ['usage-summary'],
        queryFn: () => usageApi.getSummary(),
        enabled: isDemo,
    });
    const emailsUsedToday = usageSummary?.today?.emailsGenerated ?? 0;
    const demoEmailLimit = tenant?.demoLimits?.emailsPerDay ?? 3;
    const defaultValues = locationState?.signal
        ? {
            signal: locationState.signal.summary,
            framework: locationState.signal.suggestedFramework,
        }
        : {};
    const generateMutation = useMutation({
        mutationFn: (data) => aiApi.generateEmails({
            prospectName: data.prospectName,
            prospectTitle: data.prospectTitle,
            prospectCompany: data.prospectCompany,
            signal: data.signal || undefined,
            socialProof: data.socialProof || undefined,
            framework: data.framework,
            senderName: data.senderName || undefined,
            senderTitle: data.senderTitle || undefined,
        }),
        onSuccess: (data) => {
            setResult({ content: data.content, framework: data.framework });
        },
    });
    const handleSubmit = (data) => {
        setResult(null);
        generateMutation.mutate(data);
    };
    return (_jsxs("div", { className: "max-w-4xl mx-auto px-4 py-8", children: [_jsxs("div", { className: "mb-6 flex items-start justify-between", children: [_jsxs("div", { children: [_jsx("h1", { className: "text-2xl font-bold text-theme-text", children: "Generate Emails" }), _jsx("p", { className: "text-sm text-theme-secondary mt-1", children: "Create personalised cold email copy in seconds." })] }), isDemo && (_jsxs("div", { className: "flex-shrink-0 ml-4 text-right", children: [_jsxs("div", { className: `text-sm font-medium px-3 py-1.5 rounded-lg ${emailsUsedToday >= demoEmailLimit
                                    ? 'text-red-300'
                                    : 'text-amber-300'}`, style: {
                                    background: emailsUsedToday >= demoEmailLimit
                                        ? 'rgba(220, 38, 38, 0.15)'
                                        : 'rgba(217, 119, 6, 0.15)',
                                    border: emailsUsedToday >= demoEmailLimit
                                        ? '1px solid rgba(220, 38, 38, 0.3)'
                                        : '1px solid rgba(217, 119, 6, 0.3)',
                                }, children: [emailsUsedToday, "/", demoEmailLimit, " emails used today"] }), _jsx("p", { className: "text-xs text-brand-400 dark:text-brand-400 mt-1", children: "Demo limit" })] }))] }), locationState?.signal && (_jsxs("div", { className: "mb-6 rounded-xl px-4 py-3", style: {
                    background: 'rgba(0, 51, 230, 0.12)',
                    border: '1px solid rgba(0, 51, 230, 0.3)',
                }, children: [_jsx("p", { className: "text-xs font-semibold text-theme-secondary uppercase tracking-wide mb-1", children: "Signal context pre-filled" }), _jsx("p", { className: "text-sm text-theme-secondary", children: locationState.signal.summary })] })), generateMutation.error && (_jsx("div", { className: "mb-6 rounded-xl px-4 py-3 text-sm text-red-300", style: { background: 'rgba(220, 38, 38, 0.1)', border: '1px solid rgba(220, 38, 38, 0.25)' }, children: generateMutation.error.message })), _jsxs("div", { className: "grid grid-cols-1 lg:grid-cols-2 gap-8", children: [_jsx("div", { className: "rounded-2xl p-6", style: CARD_STYLE, children: _jsx(ProspectForm, { onSubmit: handleSubmit, isLoading: generateMutation.isPending, defaultValues: defaultValues }) }), _jsxs("div", { children: [generateMutation.isPending && (_jsxs("div", { className: "rounded-2xl p-8 flex flex-col items-center justify-center text-center gap-3", style: CARD_STYLE, children: [_jsx("div", { className: "w-8 h-8 rounded-full animate-spin", style: { border: '3px solid rgba(77, 120, 255, 0.2)', borderTopColor: '#00b4ff' } }), _jsx("p", { className: "text-sm text-theme-secondary", children: "Crafting your emails..." })] })), result && !generateMutation.isPending && (_jsx(EmailDraftPreview, { content: result.content, framework: result.framework })), !result && !generateMutation.isPending && (_jsxs("div", { className: "rounded-2xl p-8 flex flex-col items-center justify-center text-center gap-2 h-full min-h-[200px]", style: {
                                    background: 'rgba(3, 11, 26, 0.4)',
                                    border: '1px dashed rgba(77, 120, 255, 0.25)',
                                }, children: [_jsx("svg", { className: "w-8 h-8 text-brand-400 dark:text-brand-400", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: _jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 1.5, d: "M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" }) }), _jsx("p", { className: "text-sm text-brand-400 dark:text-brand-400", children: "Your generated email will appear here" })] }))] })] })] }));
}
