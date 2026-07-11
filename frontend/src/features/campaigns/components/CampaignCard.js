import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { StatusBadge } from './StatusBadge';
export function CampaignCard({ campaign, onDelete, }) {
    const navigate = useNavigate();
    const { t } = useTranslation();
    const isChat = !campaign.summary;
    const destination = isChat
        ? `/campaigns/${campaign.id}/chat`
        : `/campaigns/${campaign.id}`;
    return (_jsxs("div", { style: { background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(77,120,255,0.15)' }, className: "rounded-xl p-5 flex flex-col gap-3", children: [_jsx("div", { className: "flex items-start justify-between gap-3", children: _jsxs("div", { className: "flex-1 min-w-0", children: [_jsxs("div", { className: "flex items-center gap-2 mb-1", children: [_jsx(StatusBadge, { status: campaign.status }), _jsx("span", { className: "text-xs text-[#85a8ff]", children: new Date(campaign.updatedAt).toLocaleDateString() })] }), _jsx("h3", { className: "text-[#f0f4ff] font-semibold truncate", children: campaign.name }), campaign.goal && (_jsx("p", { className: "text-sm text-[#85a8ff] mt-1 line-clamp-2", children: campaign.goal }))] }) }), _jsxs("div", { className: "flex items-center gap-2 pt-1", children: [_jsx("button", { onClick: () => navigate(destination), style: { background: 'linear-gradient(135deg, #0033e6, #00b4ff)' }, className: "flex-1 py-1.5 rounded-lg text-sm font-medium text-white text-center", children: isChat ? t('campaigns.continueBuilding') : t('campaigns.viewCampaign') }), _jsx("button", { onClick: () => onDelete(campaign.id), className: "px-3 py-1.5 rounded-lg text-sm text-[#85a8ff] hover:text-red-400 hover:bg-[rgba(255,60,60,0.08)] transition-colors", children: t('campaigns.delete') })] })] }));
}
