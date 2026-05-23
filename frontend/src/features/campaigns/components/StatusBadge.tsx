import { useTranslation } from 'react-i18next';
import type { Campaign } from '../../../types';

const STYLES: Record<Campaign['status'], string> = {
  draft: 'bg-[rgba(77,120,255,0.15)] text-[#85a8ff]',
  confirmed: 'bg-[rgba(0,180,100,0.15)] text-[#00c875]',
  active: 'bg-[rgba(0,180,255,0.15)] text-[#00b4ff]',
  completed: 'bg-[rgba(167,139,250,0.18)] text-[#c4b5fd]',
};

export function StatusBadge({ status }: { status: Campaign['status'] }) {
  const { t } = useTranslation('campaigns');
  return (
    <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${STYLES[status]}`}>
      {t(`status.${status}`, { defaultValue: status })}
    </span>
  );
}
