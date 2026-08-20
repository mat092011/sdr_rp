import { useTranslation } from 'react-i18next';

type Tab = 'password' | 'magic' | 'forgot';

interface LoginTabsProps {
  tab: Tab;
  onTabChange: (tab: Tab) => void;
}

export function LoginTabs({ tab, onTabChange }: LoginTabsProps) {
  const { t } = useTranslation('auth');
  const labels: Record<Tab, string> = {
    password: t('login.tabs.password'),
    magic: t('login.tabs.magic'),
    forgot: t('login.tabs.forgot'),
  };
  return (
    <div className="flex rounded-lg border border-brand/20 bg-brand/5 p-1 mb-6">
      {(['password', 'magic', 'forgot'] as Tab[]).map((tk) => (
        <button
          key={tk}
          type="button"
          onClick={() => onTabChange(tk)}
          className={`flex-1 text-sm font-medium py-1.5 rounded-md transition-colors ${
            tab === tk
              ? 'bg-brand-600 text-white shadow-xs'
              : 'text-content-muted hover:text-content-primary'
          }`}
        >
          {labels[tk]}
        </button>
      ))}
    </div>
  );
}
