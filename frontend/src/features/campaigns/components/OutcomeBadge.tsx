import { useTranslation } from 'react-i18next';
import type { CampaignOutcome } from '../../../types';
import { Badge } from '../../../components/ui';

const STYLES: Record<CampaignOutcome, string> = {
  successful: 'bg-[rgba(0,180,100,0.15)] text-[#00c875]',
  failed: 'bg-[rgba(255,60,60,0.15)] text-[#ff6b6b]',
};

export function OutcomeBadge({ outcome }: { outcome: CampaignOutcome }) {
  const { t } = useTranslation('campaigns');
  return (
    <Badge className={STYLES[outcome]}>
      {t(`outcome.${outcome}`, { defaultValue: outcome })}
    </Badge>
  );
}
