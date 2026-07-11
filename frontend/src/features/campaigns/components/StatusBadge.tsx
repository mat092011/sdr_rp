import { useTranslation } from 'react-i18next';
import type { Campaign } from '../../../types';

export function StatusBadge({ status }: { status: Campaign['status'] }) {
  const { t } = useTranslation();
  const styles: Record<Campaign['status'], string> = {
    draft: 'bg-[rgba(77,120,255,0.15)] text-[#85a8ff]',
    confirmed: 'bg-[rgba(0,180,100,0.15)] text-[#00c875]',
    active: 'bg-[rgba(0,180,255,0.15)] text-[#00b4ff]',
  };
  return (
    <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${styles[status]}`}>
      {t(`campaigns.status.${status}`)}
    </span>
  );
}
