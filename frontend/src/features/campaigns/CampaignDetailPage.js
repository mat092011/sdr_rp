import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { campaignApi } from '../../api/gateway';
function SummaryView({ summary }) {
    const lines = summary.split('\n');
    return (_jsx("div", { className: "space-y-1 text-sm text-theme-secondary leading-relaxed", children: lines.map((line, i) => {
            if (line.startsWith('## '))
                return _jsx("p", { className: "font-bold text-theme-text text-base mt-4 mb-1 first:mt-0", children: line.slice(3) }, i);
            if (line.startsWith('# '))
                return _jsx("p", { className: "font-bold text-theme-text text-lg mt-4 mb-1 first:mt-0", children: line.slice(2) }, i);
            if (line.startsWith('- ') || line.startsWith('* '))
                return _jsx("p", { className: "pl-3 before:content-['\u2022'] before:mr-2 before:text-brand-400 dark:text-brand-400", children: line.slice(2) }, i);
            if (line === '')
                return _jsx("div", { className: "h-1.5" }, i);
            return _jsx("p", { children: line }, i);
        }) }));
}
function ContextField({ label, value, onChange, }) {
    return (_jsxs("div", { children: [_jsx("label", { className: "text-xs font-medium text-theme-secondary uppercase tracking-wide block mb-1", children: label }), _jsx("textarea", { value: value, onChange: (e) => onChange(e.target.value), rows: 2, style: { background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(77,120,255,0.18)' }, className: "w-full rounded-lg px-3 py-2 text-sm text-theme-text resize-none outline-none focus:border-[rgba(77,120,255,0.45)] transition-colors" })] }));
}
function TagsField({ label, tags, onChange, }) {
    const [draft, setDraft] = useState('');
    const addTag = () => {
        const t = draft.trim();
        if (t && !tags.includes(t))
            onChange([...tags, t]);
        setDraft('');
    };
    return (_jsxs("div", { children: [_jsx("label", { className: "text-xs font-medium text-theme-secondary uppercase tracking-wide block mb-1", children: label }), _jsx("div", { className: "flex flex-wrap gap-1.5 mb-2", children: tags.map((t) => (_jsxs("span", { style: { background: 'var(--bg-panel-border)', border: '1px solid rgba(77,120,255,0.25)' }, className: "text-xs text-theme-secondary px-2 py-0.5 rounded-full flex items-center gap-1", children: [t, _jsx("button", { onClick: () => onChange(tags.filter((x) => x !== t)), className: "hover:text-theme-danger transition-colors leading-none", children: "\u00D7" })] }, t))) }), _jsxs("div", { className: "flex gap-2", children: [_jsx("input", { value: draft, onChange: (e) => setDraft(e.target.value), onKeyDown: (e) => { if (e.key === 'Enter') {
                            e.preventDefault();
                            addTag();
                        } }, placeholder: "Add and press Enter", style: { background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(77,120,255,0.18)' }, className: "flex-1 rounded-lg px-3 py-1.5 text-sm text-theme-text placeholder-[#4a6080] outline-none focus:border-[rgba(77,120,255,0.45)] transition-colors" }), _jsx("button", { onClick: addTag, className: "px-3 py-1.5 text-xs text-theme-secondary hover:text-theme-text border border-theme-panel-border rounded-lg transition-colors", children: "Add" })] })] }));
}
export function CampaignDetailPage() {
    const { id } = useParams();
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const [editMode, setEditMode] = useState(false);
    const [localCtx, setLocalCtx] = useState(null);
    const { data: campaign, isLoading } = useQuery({
        queryKey: ['campaign', id],
        queryFn: () => campaignApi.get(id),
        enabled: !!id,
    });
    useEffect(() => {
        if (campaign && !localCtx)
            setLocalCtx(campaign.context);
    }, [campaign]);
    const saveMutation = useMutation({
        mutationFn: () => campaignApi.update(id, { context: localCtx ?? undefined }),
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: ['campaign', id] });
            setEditMode(false);
        },
    });
    if (isLoading || !campaign) {
        return (_jsx("div", { className: "flex items-center justify-center min-h-screen text-theme-secondary text-sm", children: "Loading campaign\u2026" }));
    }
    const ctx = localCtx ?? campaign.context;
    const updateCtx = (patch) => setLocalCtx((prev) => ({ ...(prev ?? campaign.context), ...patch }));
    const updateIcp = (patch) => setLocalCtx((prev) => ({
        ...(prev ?? campaign.context),
        icp: { ...(prev ?? campaign.context).icp, ...patch },
    }));
    return (_jsxs("div", { className: "max-w-3xl mx-auto px-4 py-8", children: [_jsx("button", { onClick: () => navigate('/campaigns'), className: "text-sm text-theme-secondary hover:text-theme-text mb-6 flex items-center gap-1 transition-colors", children: "\u2190 All campaigns" }), _jsxs("div", { className: "flex items-start justify-between gap-4 mb-6", children: [_jsxs("div", { children: [_jsx("h1", { className: "text-xl font-bold text-theme-text", children: campaign.name }), campaign.goal && (_jsx("p", { className: "text-sm text-theme-secondary mt-1", children: campaign.goal }))] }), _jsx("div", { className: "flex gap-2 flex-shrink-0", children: _jsx("button", { onClick: () => navigate(`/campaigns/${id}/chat`), className: "px-3 py-1.5 text-xs text-theme-secondary border border-theme-panel-border rounded-lg hover:text-theme-text transition-colors", children: "View chat" }) })] }), _jsxs("div", { className: "grid grid-cols-2 gap-3 mb-8", children: [_jsxs(Link, { to: `/research?campaignId=${id}`, style: { background: 'rgba(77,120,255,0.12)', border: '1px solid rgba(77,120,255,0.25)' }, className: "rounded-xl p-4 flex items-center gap-3 hover:bg-theme-alpha-20 transition-colors group", children: [_jsx("div", { style: { background: 'rgba(77,120,255,0.2)' }, className: "w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0", children: _jsx("svg", { className: "w-4 h-4 text-brand-400 dark:text-brand-400", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: _jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" }) }) }), _jsxs("div", { children: [_jsx("p", { className: "text-sm font-semibold text-theme-text", children: "Find prospects" }), _jsx("p", { className: "text-xs text-theme-secondary", children: "Research companies & signals" })] })] }), _jsxs(Link, { to: `/train?campaignId=${id}`, style: { background: 'rgba(0,180,100,0.08)', border: '1px solid rgba(0,180,100,0.2)' }, className: "rounded-xl p-4 flex items-center gap-3 hover:bg-[rgba(0,180,100,0.14)] transition-colors group", children: [_jsx("div", { style: { background: 'rgba(0,180,100,0.15)' }, className: "w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0", children: _jsx("svg", { className: "w-4 h-4 text-theme-success", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: _jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" }) }) }), _jsxs("div", { children: [_jsx("p", { className: "text-sm font-semibold text-theme-text", children: "Practice this campaign" }), _jsx("p", { className: "text-xs text-theme-secondary", children: "Train with ICP-matched prospect" })] })] })] }), campaign.summary && (_jsxs("div", { style: { background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(77,120,255,0.12)' }, className: "rounded-xl p-5 mb-6", children: [_jsx("h2", { className: "text-sm font-semibold text-theme-text mb-3", children: "Campaign brief" }), _jsx(SummaryView, { summary: campaign.summary })] })), _jsxs("div", { style: { background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(77,120,255,0.12)' }, className: "rounded-xl p-5", children: [_jsxs("div", { className: "flex items-center justify-between mb-4", children: [_jsx("h2", { className: "text-sm font-semibold text-theme-text", children: "Campaign context" }), !editMode ? (_jsx("button", { onClick: () => { setLocalCtx(campaign.context); setEditMode(true); }, className: "text-xs text-theme-secondary hover:text-theme-text px-3 py-1 border border-theme-panel-border rounded-lg transition-colors", children: "Edit" })) : (_jsxs("div", { className: "flex gap-2", children: [_jsx("button", { onClick: () => { setLocalCtx(null); setEditMode(false); }, className: "text-xs text-theme-secondary hover:text-theme-text px-3 py-1 transition-colors", children: "Cancel" }), _jsx("button", { onClick: () => saveMutation.mutate(), disabled: saveMutation.isPending, style: { background: 'linear-gradient(135deg, #0033e6, #00b4ff)' }, className: "text-xs text-white px-3 py-1 rounded-lg disabled:opacity-50", children: saveMutation.isPending ? 'Saving…' : 'Save' })] }))] }), editMode ? (_jsxs("div", { className: "space-y-4", children: [_jsx(ContextField, { label: "Product name", value: ctx.productName ?? '', onChange: (v) => updateCtx({ productName: v }) }), _jsx(ContextField, { label: "What it does", value: ctx.productDescription ?? '', onChange: (v) => updateCtx({ productDescription: v }) }), _jsx(TagsField, { label: "Key capabilities", tags: ctx.productCapabilities, onChange: (v) => updateCtx({ productCapabilities: v }) }), _jsx(TagsField, { label: "Pain points solved", tags: ctx.painPoints, onChange: (v) => updateCtx({ painPoints: v }) }), _jsx(ContextField, { label: "Average contract value", value: ctx.averageContractValue ?? '', onChange: (v) => updateCtx({ averageContractValue: v }) }), _jsx(ContextField, { label: "Deal cycle length", value: ctx.dealCycleLength ?? '', onChange: (v) => updateCtx({ dealCycleLength: v }) }), _jsx(TagsField, { label: "ICP \u2014 industries", tags: ctx.icp.industries, onChange: (v) => updateIcp({ industries: v }) }), _jsx(TagsField, { label: "ICP \u2014 company sizes", tags: ctx.icp.companySizes, onChange: (v) => updateIcp({ companySizes: v }) }), _jsx(TagsField, { label: "ICP \u2014 buyer titles", tags: ctx.icp.titles, onChange: (v) => updateIcp({ titles: v }) }), _jsx(TagsField, { label: "ICP \u2014 geographies", tags: ctx.icp.geographies, onChange: (v) => updateIcp({ geographies: v }) }), _jsx(ContextField, { label: "What has previously worked", value: ctx.bestPractices ?? '', onChange: (v) => updateCtx({ bestPractices: v }) }), _jsx(TagsField, { label: "Common objections", tags: ctx.commonObjections, onChange: (v) => updateCtx({ commonObjections: v }) }), _jsx(ContextField, { label: "Competitive landscape", value: ctx.competitiveLandscape ?? '', onChange: (v) => updateCtx({ competitiveLandscape: v }) }), _jsx(ContextField, { label: "Preferred outreach tone", value: ctx.toneStyle ?? '', onChange: (v) => updateCtx({ toneStyle: v }) })] })) : (_jsx("div", { className: "space-y-3 text-sm", children: [
                            { label: 'Product', value: ctx.productName },
                            { label: 'Description', value: ctx.productDescription },
                            { label: 'Capabilities', value: ctx.productCapabilities.join(', ') },
                            { label: 'Pain points', value: ctx.painPoints.join(', ') },
                            { label: 'ACV', value: ctx.averageContractValue },
                            { label: 'Deal cycle', value: ctx.dealCycleLength },
                            { label: 'Industries', value: ctx.icp.industries.join(', ') },
                            { label: 'Company sizes', value: ctx.icp.companySizes.join(', ') },
                            { label: 'Buyer titles', value: ctx.icp.titles.join(', ') },
                            { label: 'Geographies', value: ctx.icp.geographies.join(', ') },
                            { label: 'Best practices', value: ctx.bestPractices },
                            { label: 'Objections', value: ctx.commonObjections.join(', ') },
                            { label: 'Competition', value: ctx.competitiveLandscape },
                            { label: 'Tone', value: ctx.toneStyle },
                        ]
                            .filter((row) => row.value)
                            .map((row) => (_jsxs("div", { className: "flex gap-3", children: [_jsx("span", { className: "text-theme-secondary w-28 flex-shrink-0", children: row.label }), _jsx("span", { className: "text-theme-secondary", children: row.value })] }, row.label))) }))] })] }));
}
