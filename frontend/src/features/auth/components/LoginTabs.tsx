type Tab = 'password' | 'magic' | 'forgot';

interface LoginTabsProps {
  tab: Tab;
  onTabChange: (tab: Tab) => void;
}

export function LoginTabs({ tab, onTabChange }: LoginTabsProps) {
  return (
    <div className="flex rounded-lg border border-gray-700 bg-gray-800/50 p-1 mb-6">
      {(['password', 'magic', 'forgot'] as Tab[]).map((t) => (
        <button
          key={t}
          type="button"
          onClick={() => onTabChange(t)}
          className={`flex-1 text-sm font-medium py-1.5 rounded-md transition-colors ${
            tab === t
              ? 'bg-brand-600 text-white shadow-sm'
              : 'text-gray-400 hover:text-white'
          }`}
        >
          {t === 'password' ? 'Password' : t === 'magic' ? 'Magic Link' : 'Reset'}
        </button>
      ))}
    </div>
  );
}
