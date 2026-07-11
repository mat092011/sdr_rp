import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { campaignApi } from '../../api/gateway';
import { SummaryView } from './components/SummaryView';
import { ContextField } from './components/ContextField';
import { TagsField } from './components/TagsField';
export function CampaignDetailPage() {
    const { id } = useParams();
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const { t } = useTranslation();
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
        return (_jsx("div", { className: "flex items-center justify-center min-h-screen text-[#85a8ff] text-sm", children: t('campaigns.detail.loading') }));
    }
    const ctx = localCtx ?? campaign.context;
    const updateCtx = (patch) => setLocalCtx((prev) => ({ ...(prev ?? campaign.context), ...patch }));
    const updateIcp = (patch) => setLocalCtx((prev) => ({
        ...(prev ?? campaign.context),
        icp: { ...(prev ?? campaign.context).icp, ...patch },
    }));
    return (_jsxs("div", { className: "max-w-3xl mx-auto px-4 py-8", children: [_jsx("button", { onClick: () => navigate('/campaigns'), className: "text-sm text-[#85a8ff] hover:text-[#f0f4ff] mb-6 flex items-center gap-1 transition-colors", children: t('campaigns.detail.allCampaigns') }), _jsxs("div", { className: "flex items-start justify-between gap-4 mb-6", children: [_jsxs("div", { children: [_jsx("h1", { className: "text-xl font-bold text-[#f0f4ff]", children: campaign.name }), campaign.goal && (_jsx("p", { className: "text-sm text-[#85a8ff] mt-1", children: campaign.goal }))] }), _jsx("div", { className: "flex gap-2 flex-shrink-0", children: _jsx("button", { onClick: () => navigate(`/campaigns/${id}/chat`), className: "px-3 py-1.5 text-xs text-[#85a8ff] border border-[rgba(77,120,255,0.2)] rounded-lg hover:text-[#f0f4ff] transition-colors", children: t('campaigns.detail.viewChat') }) })] }), _jsxs("div", { className: "grid grid-cols-2 gap-3 mb-8", children: [_jsxs(Link, { to: `/research?campaignId=${id}`, style: { background: 'rgba(77,120,255,0.12)', border: '1px solid rgba(77,120,255,0.25)' }, className: "rounded-xl p-4 flex items-center gap-3 hover:bg-[rgba(77,120,255,0.2)] transition-colors group", children: [_jsx("div", { style: { background: 'rgba(77,120,255,0.2)' }, className: "w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0", children: _jsx("svg", { className: "w-4 h-4 text-[#4d78ff]", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: _jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" }) }) }), _jsxs("div", { children: [_jsx("p", { className: "text-sm font-semibold text-[#f0f4ff]", children: t('campaigns.detail.findProspects') }), _jsx("p", { className: "text-xs text-[#85a8ff]", children: t('campaigns.detail.findProspectsDesc') })] })] }), _jsxs(Link, { to: `/train?campaignId=${id}`, style: { background: 'rgba(0,180,100,0.08)', border: '1px solid rgba(0,180,100,0.2)' }, className: "rounded-xl p-4 flex items-center gap-3 hover:bg-[rgba(0,180,100,0.14)] transition-colors group", children: [_jsx("div", { style: { background: 'rgba(0,180,100,0.15)' }, className: "w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0", children: _jsx("svg", { className: "w-4 h-4 text-[#00c875]", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: _jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" }) }) }), _jsxs("div", { children: [_jsx("p", { className: "text-sm font-semibold text-[#f0f4ff]", children: t('campaigns.detail.practiceCampaign') }), _jsx("p", { className: "text-xs text-[#85a8ff]", children: t('campaigns.detail.practiceDesc') })] })] })] }), campaign.summary && (_jsxs("div", { style: { background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(77,120,255,0.12)' }, className: "rounded-xl p-5 mb-6", children: [_jsx("h2", { className: "text-sm font-semibold text-[#f0f4ff] mb-3", children: t('campaigns.detail.brief') }), _jsx(SummaryView, { summary: campaign.summary })] })), _jsxs("div", { style: { background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(77,120,255,0.12)' }, className: "rounded-xl p-5", children: [_jsxs("div", { className: "flex items-center justify-between mb-4", children: [_jsx("h2", { className: "text-sm font-semibold text-[#f0f4ff]", children: t('campaigns.detail.context') }), !editMode ? (_jsx("button", { onClick: () => { setLocalCtx(campaign.context); setEditMode(true); }, className: "text-xs text-[#85a8ff] hover:text-[#f0f4ff] px-3 py-1 border border-[rgba(77,120,255,0.2)] rounded-lg transition-colors", children: t('common.edit') })) : (_jsxs("div", { className: "flex gap-2", children: [_jsx("button", { onClick: () => { setLocalCtx(null); setEditMode(false); }, className: "text-xs text-[#85a8ff] hover:text-[#f0f4ff] px-3 py-1 transition-colors", children: t('common.cancel') }), _jsx("button", { onClick: () => saveMutation.mutate(), disabled: saveMutation.isPending, style: { background: 'linear-gradient(135deg, #0033e6, #00b4ff)' }, className: "text-xs text-white px-3 py-1 rounded-lg disabled:opacity-50", children: saveMutation.isPending ? t('common.saving') : t('common.save') })] }))] }), editMode ? (_jsxs("div", { className: "space-y-4", children: [_jsx(ContextField, { label: t('campaigns.detail.productName'), value: ctx.productName ?? '', onChange: (v) => updateCtx({ productName: v }) }), _jsx(ContextField, { label: t('campaigns.detail.productDescription'), value: ctx.productDescription ?? '', onChange: (v) => updateCtx({ productDescription: v }) }), _jsx(TagsField, { label: t('campaigns.detail.capabilities'), tags: ctx.productCapabilities, onChange: (v) => updateCtx({ productCapabilities: v }) }), _jsx(TagsField, { label: t('campaigns.detail.painPoints'), tags: ctx.painPoints, onChange: (v) => updateCtx({ painPoints: v }) }), _jsx(ContextField, { label: t('campaigns.detail.acv'), value: ctx.averageContractValue ?? '', onChange: (v) => updateCtx({ averageContractValue: v }) }), _jsx(ContextField, { label: t('campaigns.detail.dealCycle'), value: ctx.dealCycleLength ?? '', onChange: (v) => updateCtx({ dealCycleLength: v }) }), _jsx(TagsField, { label: t('campaigns.detail.icpIndustries'), tags: ctx.icp.industries, onChange: (v) => updateIcp({ industries: v }) }), _jsx(TagsField, { label: t('campaigns.detail.icpSizes'), tags: ctx.icp.companySizes, onChange: (v) => updateIcp({ companySizes: v }) }), _jsx(TagsField, { label: t('campaigns.detail.icpTitles'), tags: ctx.icp.titles, onChange: (v) => updateIcp({ titles: v }) }), _jsx(TagsField, { label: t('campaigns.detail.icpGeographies'), tags: ctx.icp.geographies, onChange: (v) => updateIcp({ geographies: v }) }), _jsx(ContextField, { label: t('campaigns.detail.bestPractices'), value: ctx.bestPractices ?? '', onChange: (v) => updateCtx({ bestPractices: v }) }), _jsx(TagsField, { label: t('campaigns.detail.objections'), tags: ctx.commonObjections, onChange: (v) => updateCtx({ commonObjections: v }) }), _jsx(ContextField, { label: t('campaigns.detail.competition'), value: ctx.competitiveLandscape ?? '', onChange: (v) => updateCtx({ competitiveLandscape: v }) }), _jsx(ContextField, { label: t('campaigns.detail.tone'), value: ctx.toneStyle ?? '', onChange: (v) => updateCtx({ toneStyle: v }) })] })) : (_jsx("div", { className: "space-y-3 text-sm", children: [
                            { label: t('campaigns.detail.rowProduct'), value: ctx.productName },
                            { label: t('campaigns.detail.rowDescription'), value: ctx.productDescription },
                            { label: t('campaigns.detail.rowCapabilities'), value: ctx.productCapabilities.join(', ') },
                            { label: t('campaigns.detail.rowPain'), value: ctx.painPoints.join(', ') },
                            { label: t('campaigns.detail.rowAcv'), value: ctx.averageContractValue },
                            { label: t('campaigns.detail.rowCycle'), value: ctx.dealCycleLength },
                            { label: t('campaigns.detail.rowIndustries'), value: ctx.icp.industries.join(', ') },
                            { label: t('campaigns.detail.rowSizes'), value: ctx.icp.companySizes.join(', ') },
                            { label: t('campaigns.detail.rowTitles'), value: ctx.icp.titles.join(', ') },
                            { label: t('campaigns.detail.rowGeographies'), value: ctx.icp.geographies.join(', ') },
                            { label: t('campaigns.detail.rowBest'), value: ctx.bestPractices },
                            { label: t('campaigns.detail.rowObjections'), value: ctx.commonObjections.join(', ') },
                            { label: t('campaigns.detail.rowCompetition'), value: ctx.competitiveLandscape },
                            { label: t('campaigns.detail.rowTone'), value: ctx.toneStyle },
                        ]
                            .filter((row) => row.value)
                            .map((row) => (_jsxs("div", { className: "flex gap-3", children: [_jsx("span", { className: "text-[#85a8ff] w-28 flex-shrink-0", children: row.label }), _jsx("span", { className: "text-[#d0dcff]", children: row.value })] }, row.label))) }))] })] }));
}
