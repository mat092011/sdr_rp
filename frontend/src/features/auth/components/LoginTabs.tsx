import { useTranslation } from 'react-i18next';

type Tab = 'password' | 'magic' | 'forgot';

interface LoginTabsProps {
  tab: Tab;
  onTabChange: (tab: Tab) => void;
}

export function LoginTabs({ tab, onTabChange }: LoginTabsProps) {
  const { t } = useTranslation();
  const labelFor = (t2: Tab) =>
    t2 === 'password' ? t('auth.tabPassword') : t2 === 'magic' ? t('auth.tabMagic') : t('auth.tabReset');

  return (
    <div className="flex rounded-lg border border-gray-700 bg-gray-800/50 p-1 mb-6">
      {(['password', 'magic', 'forgot'] as Tab[]).map((tabId) => (
        <button
          key={tabId}
          type="button"
          onClick={() => onTabChange(tabId)}
          className={`flex-1 text-sm font-medium py-1.5 rounded-md transition-colors ${
            tab === tabId
              ? 'bg-brand-600 text-white shadow-sm'
              : 'text-gray-400 hover:text-white'
          }`}
        >
          {labelFor(tabId)}
        </button>
      ))}
    </div>
  );
}
