import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { campaignApi } from '../../api/gateway';
import { CampaignCard } from './components/CampaignCard';
export function CampaignsPage() {
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const { t } = useTranslation();
    const [goal, setGoal] = useState('');
    const [showForm, setShowForm] = useState(false);
    const { data: campaigns = [], isLoading } = useQuery({
        queryKey: ['campaigns'],
        queryFn: () => campaignApi.list(),
    });
    const createMutation = useMutation({
        mutationFn: (g) => campaignApi.create({ name: 'New Campaign', goal: g }),
        onSuccess: (campaign) => {
            void queryClient.invalidateQueries({ queryKey: ['campaigns'] });
            navigate(`/campaigns/${campaign.id}/chat`);
        },
    });
    const deleteMutation = useMutation({
        mutationFn: (id) => campaignApi.delete(id),
        onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['campaigns'] }),
    });
    const handleCreate = () => {
        if (!goal.trim())
            return;
        createMutation.mutate(goal.trim());
    };
    return (_jsxs("div", { className: "max-w-4xl mx-auto px-4 py-10", children: [_jsxs("div", { className: "flex items-center justify-between mb-8", children: [_jsxs("div", { children: [_jsx("h1", { className: "text-2xl font-bold text-[#f0f4ff]", children: t('campaigns.title') }), _jsx("p", { className: "text-sm text-[#85a8ff] mt-1", children: t('campaigns.subtitle') })] }), _jsx("button", { onClick: () => setShowForm((v) => !v), style: { background: 'linear-gradient(135deg, #0033e6, #00b4ff)' }, className: "px-4 py-2 rounded-lg text-sm font-semibold text-white", children: t('campaigns.newCampaign') })] }), showForm && (_jsxs("div", { style: { background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(77,120,255,0.2)' }, className: "rounded-xl p-5 mb-6", children: [_jsx("p", { className: "text-sm font-medium text-[#f0f4ff] mb-3", children: t('campaigns.whatAchieve') }), _jsx("textarea", { value: goal, onChange: (e) => setGoal(e.target.value), placeholder: t('campaigns.goalPlaceholder'), rows: 3, style: { background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(77,120,255,0.2)' }, className: "w-full rounded-lg px-3 py-2 text-sm text-[#f0f4ff] placeholder-[#4a6080] resize-none outline-none focus:border-[rgba(77,120,255,0.5)] transition-colors" }), _jsxs("div", { className: "flex gap-2 mt-3", children: [_jsx("button", { onClick: handleCreate, disabled: !goal.trim() || createMutation.isPending, style: { background: 'linear-gradient(135deg, #0033e6, #00b4ff)' }, className: "px-4 py-2 rounded-lg text-sm font-semibold text-white disabled:opacity-50", children: createMutation.isPending ? t('campaigns.creating') : t('campaigns.startBuilding') }), _jsx("button", { onClick: () => { setShowForm(false); setGoal(''); }, className: "px-4 py-2 rounded-lg text-sm text-[#85a8ff] hover:text-[#f0f4ff] transition-colors", children: t('common.cancel') })] })] })), isLoading ? (_jsx("div", { className: "text-center text-[#85a8ff] py-16 text-sm", children: t('campaigns.loading') })) : campaigns.length === 0 ? (_jsxs("div", { className: "text-center py-20", children: [_jsx("div", { style: { background: 'linear-gradient(135deg, #0033e6, #00b4ff)' }, className: "w-14 h-14 rounded-2xl flex items-center justify-center mx-auto mb-4", children: _jsx("svg", { className: "w-7 h-7 text-white", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: _jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" }) }) }), _jsx("h2", { className: "text-[#f0f4ff] font-semibold text-lg mb-2", children: t('campaigns.noCampaignsTitle') }), _jsx("p", { className: "text-sm text-[#85a8ff] mb-6 max-w-sm mx-auto", children: t('campaigns.noCampaignsDesc') }), _jsx("button", { onClick: () => setShowForm(true), style: { background: 'linear-gradient(135deg, #0033e6, #00b4ff)' }, className: "px-5 py-2.5 rounded-lg text-sm font-semibold text-white", children: t('campaigns.buildFirst') })] })) : (_jsx("div", { className: "grid gap-4 sm:grid-cols-2", children: campaigns.map((c) => (_jsx(CampaignCard, { campaign: c, onDelete: (id) => deleteMutation.mutate(id) }, c.id))) }))] }));
}
