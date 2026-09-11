import { useTranslation } from 'react-i18next';
import type { CampaignOutcome } from '../../../types';
import { Badge } from '../../../components/ui';

/**
 * How a closed campaign ended. Was two hex pairs — `#00c875` on a 15% wash of itself and `#ff6b6b` on
 * the same — picked against the dark page, so on the light one "Successful" was a pale green word on a
 * pale green pill. The state tokens carry the legible on-surface value for both themes.
 */
const STYLES: Record<CampaignOutcome, string> = {
  successful: 'bg-success-surface text-success-on',
  failed: 'bg-danger-surface text-danger-on',
};

export function OutcomeBadge({ outcome }: { outcome: CampaignOutcome }) {
  const { t } = useTranslation('campaigns');
  return (
    <Badge className={STYLES[outcome]}>
      {t(`outcome.${outcome}`, { defaultValue: outcome })}
    </Badge>
  );
}
