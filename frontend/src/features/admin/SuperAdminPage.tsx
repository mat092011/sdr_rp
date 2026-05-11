import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { tenantApi } from '../../api/gateway';
import type { Tenant } from '../../types';
import { TenantsTab } from './components/TenantsTab';
import { UsersTab } from './components/UsersTab';
import { UsageTab } from './components/UsageTab';
import { GlobalPromptsTab } from './components/GlobalPromptsTab';

type SuperAdminTab = 'tenants' | 'users' | 'usage' | 'prompts';

export function SuperAdminPage() {
  const [activeTab, setActiveTab] = useState<SuperAdminTab>('tenants');

  const { data: tenants = [] } = useQuery({
    queryKey: ['tenants'],
    queryFn: () => tenantApi.list(),
  });

  const tabs: { id: SuperAdminTab; label: string }[] = [
    { id: 'tenants', label: 'Tenants' },
    { id: 'users', label: 'Users' },
    { id: 'usage', label: 'Usage' },
    { id: 'prompts', label: 'Prompts' },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-white">Super Admin</h1>
        <p className="text-sm text-gray-400 mt-1">Platform administration</p>
      </div>

      <div className="border-b border-gray-700 mb-6">
        <nav className="flex gap-6">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id)}
              className={`pb-3 text-sm font-medium border-b-2 transition-colors ${activeTab === t.id ? 'border-brand-600 text-brand-600' : 'border-transparent text-gray-400 hover:text-white'}`}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </div>

      {activeTab === 'tenants' && <TenantsTab />}
      {activeTab === 'users' && <UsersTab tenants={tenants as Tenant[]} />}
      {activeTab === 'usage' && <UsageTab />}
      {activeTab === 'prompts' && <GlobalPromptsTab />}
    </div>
  );
}
