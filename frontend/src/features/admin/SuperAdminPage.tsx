import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TenantsTab } from './components/TenantsTab';
import { UsersTab } from './components/UsersTab';
import { UsageTab } from './components/UsageTab';
import { GlobalPromptsTab } from './components/GlobalPromptsTab';

type SuperAdminTab = 'tenants' | 'users' | 'usage' | 'prompts';

export function SuperAdminPage() {
  const [activeTab, setActiveTab] = useState<SuperAdminTab>('tenants');
  const { t } = useTranslation();

  const tabs: { id: SuperAdminTab; label: string }[] = [
    { id: 'tenants', label: t('admin.tabs.tenants') },
    { id: 'users', label: t('admin.tabs.users') },
    { id: 'usage', label: t('admin.tabs.usage') },
    { id: 'prompts', label: t('admin.tabs.prompts') },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-white">{t('admin.superAdmin')}</h1>
        <p className="text-sm text-gray-400 mt-1">{t('admin.platformAdmin')}</p>
      </div>

      <div className="border-b border-gray-700 mb-6">
        <nav className="flex gap-6">
          {tabs.map((tabItem) => (
            <button
              key={tabItem.id}
              onClick={() => setActiveTab(tabItem.id)}
              className={`pb-3 text-sm font-medium border-b-2 transition-colors ${activeTab === tabItem.id ? 'border-brand-600 text-brand-600' : 'border-transparent text-gray-400 hover:text-white'}`}
            >
              {tabItem.label}
            </button>
          ))}
        </nav>
      </div>

      {activeTab === 'tenants' && <TenantsTab />}
      {activeTab === 'users' && <UsersTab />}
      {activeTab === 'usage' && <UsageTab />}
      {activeTab === 'prompts' && <GlobalPromptsTab />}
    </div>
  );
}
