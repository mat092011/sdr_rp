import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { campaignApi } from '../../api/gateway';
function StatusBadge({ status }) {
    const styles = {
        draft: 'bg-[rgba(77,120,255,0.15)] text-[#85a8ff]',
        confirmed: 'bg-[rgba(0,180,100,0.15)] text-[#00c875]',
        active: 'bg-[rgba(0,180,255,0.15)] text-[#00b4ff]',
    };
    return (_jsx("span", { className: `text-xs font-medium px-2 py-0.5 rounded-full ${styles[status]}`, children: status }));
}
function CampaignCard({ campaign, onDelete, }) {
    const navigate = useNavigate();
    const isChat = !campaign.summary;
    const destination = isChat
        ? `/campaigns/${campaign.id}/chat`
        : `/campaigns/${campaign.id}`;
    return (_jsxs("div", { style: { background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(77,120,255,0.15)' }, className: "rounded-xl p-5 flex flex-col gap-3", children: [_jsx("div", { className: "flex items-start justify-between gap-3", children: _jsxs("div", { className: "flex-1 min-w-0", children: [_jsxs("div", { className: "flex items-center gap-2 mb-1", children: [_jsx(StatusBadge, { status: campaign.status }), _jsx("span", { className: "text-xs text-[#85a8ff]", children: new Date(campaign.updatedAt).toLocaleDateString() })] }), _jsx("h3", { className: "text-[#f0f4ff] font-semibold truncate", children: campaign.name }), campaign.goal && (_jsx("p", { className: "text-sm text-[#85a8ff] mt-1 line-clamp-2", children: campaign.goal }))] }) }), _jsxs("div", { className: "flex items-center gap-2 pt-1", children: [_jsx("button", { onClick: () => navigate(destination), style: { background: 'linear-gradient(135deg, #0033e6, #00b4ff)' }, className: "flex-1 py-1.5 rounded-lg text-sm font-medium text-white text-center", children: isChat ? 'Continue building' : 'View campaign' }), !isChat && (_jsx("button", { onClick: () => navigate(`/train?campaignId=${campaign.id}`), style: { background: 'rgba(0,180,100,0.15)', color: '#00c875' }, className: "flex-1 py-1.5 rounded-lg text-sm font-medium text-center hover:bg-[rgba(0,180,100,0.25)] transition-colors", children: "Practice" })), _jsx("button", { onClick: () => onDelete(campaign.id), className: "px-3 py-1.5 rounded-lg text-sm text-[#85a8ff] hover:text-red-400 hover:bg-[rgba(255,60,60,0.08)] transition-colors", children: "Delete" })] })] }));
}
export function CampaignsPage() {
    const navigate = useNavigate();
    const queryClient = useQueryClient();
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
    return (_jsxs("div", { className: "max-w-4xl mx-auto px-4 py-10", children: [_jsxs("div", { className: "flex items-center justify-between mb-8", children: [_jsxs("div", { children: [_jsx("h1", { className: "text-2xl font-bold text-[#f0f4ff]", children: "Campaigns" }), _jsx("p", { className: "text-sm text-[#85a8ff] mt-1", children: "Build targeted outreach strategies with AI guidance." })] }), _jsx("button", { onClick: () => setShowForm((v) => !v), style: { background: 'linear-gradient(135deg, #0033e6, #00b4ff)' }, className: "px-4 py-2 rounded-lg text-sm font-semibold text-white", children: "+ New Campaign" })] }), showForm && (_jsxs("div", { style: { background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(77,120,255,0.2)' }, className: "rounded-xl p-5 mb-6", children: [_jsx("p", { className: "text-sm font-medium text-[#f0f4ff] mb-3", children: "What are you trying to achieve with this campaign?" }), _jsx("textarea", { value: goal, onChange: (e) => setGoal(e.target.value), placeholder: "e.g. We're expanding into LatAm and want to build our first targeted outbound campaign for the region.", rows: 3, style: { background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(77,120,255,0.2)' }, className: "w-full rounded-lg px-3 py-2 text-sm text-[#f0f4ff] placeholder-[#4a6080] resize-none outline-none focus:border-[rgba(77,120,255,0.5)] transition-colors" }), _jsxs("div", { className: "flex gap-2 mt-3", children: [_jsx("button", { onClick: handleCreate, disabled: !goal.trim() || createMutation.isPending, style: { background: 'linear-gradient(135deg, #0033e6, #00b4ff)' }, className: "px-4 py-2 rounded-lg text-sm font-semibold text-white disabled:opacity-50", children: createMutation.isPending ? 'Creating…' : 'Start building' }), _jsx("button", { onClick: () => { setShowForm(false); setGoal(''); }, className: "px-4 py-2 rounded-lg text-sm text-[#85a8ff] hover:text-[#f0f4ff] transition-colors", children: "Cancel" })] })] })), isLoading ? (_jsx("div", { className: "text-center text-[#85a8ff] py-16 text-sm", children: "Loading campaigns\u2026" })) : campaigns.length === 0 ? (_jsxs("div", { className: "text-center py-20", children: [_jsx("div", { style: { background: 'linear-gradient(135deg, #0033e6, #00b4ff)' }, className: "w-14 h-14 rounded-2xl flex items-center justify-center mx-auto mb-4", children: _jsx("svg", { className: "w-7 h-7 text-white", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: _jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" }) }) }), _jsx("h2", { className: "text-[#f0f4ff] font-semibold text-lg mb-2", children: "No campaigns yet" }), _jsx("p", { className: "text-sm text-[#85a8ff] mb-6 max-w-sm mx-auto", children: "Start your first campaign and let AI help you build a targeted outreach strategy." }), _jsx("button", { onClick: () => setShowForm(true), style: { background: 'linear-gradient(135deg, #0033e6, #00b4ff)' }, className: "px-5 py-2.5 rounded-lg text-sm font-semibold text-white", children: "Build your first campaign" })] })) : (_jsx("div", { className: "grid gap-4 sm:grid-cols-2", children: campaigns.map((c) => (_jsx(CampaignCard, { campaign: c, onDelete: (id) => deleteMutation.mutate(id) }, c.id))) }))] }));
}
