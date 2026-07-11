import { useTranslation } from 'react-i18next';
import type { Campaign } from '../../../types';
import { Badge } from '../../../components/ui';

const STYLES: Record<Campaign['status'], string> = {
  draft: 'bg-brand-400/[15%] text-content-muted',
  confirmed: 'bg-[rgba(0,180,100,0.15)] text-[#00c875]',
  active: 'bg-[rgba(0,180,255,0.15)] text-[#00b4ff]',
  completed: 'bg-[rgba(167,139,250,0.18)] text-[#c4b5fd]',
};

export function StatusBadge({ status }: { status: Campaign['status'] }) {
  const { t } = useTranslation('campaigns');
  return (
    <Badge className={STYLES[status]}>
      {t(`status.${status}`, { defaultValue: status })}
    </Badge>
  );
}
