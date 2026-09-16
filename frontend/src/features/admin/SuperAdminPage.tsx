import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TenantsTab } from './components/TenantsTab';
import { UsersTab } from './components/UsersTab';
import { UsageTab } from './components/UsageTab';
import { LatencyTab } from './components/LatencyTab';
import { ModelConfigTab } from './components/ModelConfigTab';
import { GenerateQualityTab } from './components/GenerateQualityTab';
import { PromptsTab } from './components/PromptsTab';
import { ProblemReportsTab } from './components/ProblemReportsTab';
import { LeadApplicationsTab } from './components/LeadApplicationsTab';
import { DemoSignupsTab } from './components/DemoSignupsTab';

type SuperAdminTab = 'tenants' | 'users' | 'usage' | 'models' | 'latency' | 'generateQuality' | 'prompts' | 'problemReports' | 'leadApplications' | 'demoSignups';

export function SuperAdminPage() {
  const { t } = useTranslation('admin');
  const [activeTab, setActiveTab] = useState<SuperAdminTab>('tenants');

  const tabs: { id: SuperAdminTab; label: string }[] = [
    { id: 'tenants', label: t('superAdmin.tabs.tenants') },
    { id: 'users', label: t('superAdmin.tabs.users') },
    { id: 'usage', label: t('superAdmin.tabs.usage') },
    { id: 'models', label: t('superAdmin.tabs.models') },
    { id: 'latency', label: t('superAdmin.tabs.latency') },
    { id: 'generateQuality', label: t('superAdmin.tabs.generateQuality') },
    { id: 'prompts', label: t('superAdmin.tabs.prompts') },
    { id: 'problemReports', label: t('superAdmin.tabs.problemReports') },
    { id: 'leadApplications', label: t('superAdmin.tabs.leadApplications') },
    { id: 'demoSignups', label: t('superAdmin.tabs.demoSignups') },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-content-primary">{t('superAdmin.title')}</h1>
        <p className="text-sm text-content-muted mt-1">{t('superAdmin.subtitle')}</p>
      </div>

      <div className="border-b border-brand/15 mb-6 -mx-4 px-4 overflow-x-auto">
        <nav className="flex gap-6 min-w-max">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`pb-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${activeTab === tab.id ? 'border-brand-600 text-brand-600' : 'border-transparent text-content-muted hover:text-content-primary'}`}
            >
              {tab.label}
            </button>
          ))}
        </nav>
      </div>

      {activeTab === 'tenants' && <TenantsTab />}
      {activeTab === 'users' && <UsersTab />}
      {activeTab === 'usage' && <UsageTab />}
      {activeTab === 'models' && <ModelConfigTab />}
      {activeTab === 'latency' && <LatencyTab />}
      {activeTab === 'generateQuality' && <GenerateQualityTab />}
      {activeTab === 'prompts' && <PromptsTab />}
      {activeTab === 'problemReports' && <ProblemReportsTab />}
      {activeTab === 'leadApplications' && <LeadApplicationsTab />}
      {activeTab === 'demoSignups' && <DemoSignupsTab />}
    </div>
  );
}
