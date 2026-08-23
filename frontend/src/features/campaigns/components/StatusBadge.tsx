import { useTranslation } from 'react-i18next';
import type { Campaign } from '../../../types';
import { Badge } from '../../../components/ui';

/**
 * Campaign status, on the state tokens.
 *
 * Was four raw tints — `bg-[rgba(0,180,255,0.15)] text-[#00b4ff]` and friends — which measured
 * 1.95:1 on the light theme because the text colour was a *fill* blue on a pale wash of itself. The
 * `-on` half of each token is the value that is legible on its own surface in both themes.
 *
 * The mapping is meaning, not decoration: a draft is inert, confirmed and active climb brand → info,
 * and completed is done rather than good, so it stays neutral.
 */
const STYLES: Record<Campaign['status'], string> = {
  draft: 'bg-surface-page/60 text-content-muted',
  confirmed: 'bg-brand-surface text-brand-on',
  active: 'bg-info-surface text-info-on',
  completed: 'bg-success-surface text-success-on',
};

export function StatusBadge({ status }: { status: Campaign['status'] }) {
  const { t } = useTranslation('campaigns');
  return (
    <Badge className={STYLES[status]}>
      {t(`status.${status}`, { defaultValue: status })}
    </Badge>
  );
}
