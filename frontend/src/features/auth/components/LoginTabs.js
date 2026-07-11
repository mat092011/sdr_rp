import { jsx as _jsx } from "react/jsx-runtime";
import { useTranslation } from 'react-i18next';
export function LoginTabs({ tab, onTabChange }) {
    const { t } = useTranslation();
    const labelFor = (t2) => t2 === 'password' ? t('auth.tabPassword') : t2 === 'magic' ? t('auth.tabMagic') : t('auth.tabReset');
    return (_jsx("div", { className: "flex rounded-lg border border-gray-700 bg-gray-800/50 p-1 mb-6", children: ['password', 'magic', 'forgot'].map((tabId) => (_jsx("button", { type: "button", onClick: () => onTabChange(tabId), className: `flex-1 text-sm font-medium py-1.5 rounded-md transition-colors ${tab === tabId
                ? 'bg-brand-600 text-white shadow-sm'
                : 'text-gray-400 hover:text-white'}`, children: labelFor(tabId) }, tabId))) }));
}
