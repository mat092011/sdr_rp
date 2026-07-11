import { jsx as _jsx } from "react/jsx-runtime";
import { useTranslation } from 'react-i18next';
export function StatusBadge({ status }) {
    const { t } = useTranslation();
    const styles = {
        draft: 'bg-[rgba(77,120,255,0.15)] text-[#85a8ff]',
        confirmed: 'bg-[rgba(0,180,100,0.15)] text-[#00c875]',
        active: 'bg-[rgba(0,180,255,0.15)] text-[#00b4ff]',
    };
    return (_jsx("span", { className: `text-xs font-medium px-2 py-0.5 rounded-full ${styles[status]}`, children: t(`campaigns.status.${status}`) }));
}
