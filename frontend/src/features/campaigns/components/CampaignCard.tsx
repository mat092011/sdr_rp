import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { Campaign } from '../../../types';
import { StatusBadge } from './StatusBadge';

export function CampaignCard({
  campaign,
  onDelete,
}: {
  campaign: Campaign;
  onDelete?: (id: string) => void;
}) {
  const navigate = useNavigate();
  const { t } = useTranslation('campaigns');
  const isChat = !campaign.summary && campaign.status === 'draft';
  const destination = isChat
    ? `/campaigns/${campaign.id}/chat`
    : `/campaigns/${campaign.id}`;
  const ctaLabel = isChat ? t('card.continueBuilding') : t('card.viewCampaign');

  return (
    <div
      style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgb(var(--brand-rgb) / 0.15)' }}
      className="rounded-xl p-5 flex flex-col gap-3"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <StatusBadge status={campaign.status} />
            <span className="text-xs text-brand-300">
              {new Date(campaign.updatedAt).toLocaleDateString()}
            </span>
          </div>
          <h3 className="text-brand-50 font-semibold truncate">{campaign.name}</h3>
          {campaign.goal && (
            <p className="text-sm text-brand-300 mt-1 line-clamp-2">{campaign.goal}</p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 pt-1">
        <button
          onClick={() => navigate(destination)}
          style={{ background: 'linear-gradient(135deg, #0033e6, #00b4ff)' }}
          className="flex-1 py-1.5 rounded-lg text-sm font-medium text-white text-center"
        >
          {ctaLabel}
        </button>
        {onDelete && (
          <button
            onClick={() => onDelete(campaign.id)}
            className="px-3 py-1.5 rounded-lg text-sm text-brand-300 hover:text-red-400 hover:bg-[rgba(255,60,60,0.08)] transition-colors"
          >
            {t('card.delete')}
          </button>
        )}
      </div>
    </div>
  );
}
