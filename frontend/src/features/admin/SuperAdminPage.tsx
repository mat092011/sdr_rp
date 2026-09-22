import { useState } from 'react';
import { PageHeader } from '../../components/ui';
import { Tabs } from '../../components/ui/base';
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

/**
 * The ten tabs, in the order they appear. `SuperAdminTab` is derived from this
 * array rather than declared beside it, so a tab cannot be listed without a body
 * or typed without being shown.
 */
const TABS = [
  { id: 'tenants', label: 'Tenants', Body: TenantsTab },
  { id: 'users', label: 'Users', Body: UsersTab },
  { id: 'usage', label: 'Usage', Body: UsageTab },
  { id: 'models', label: 'AI model', Body: ModelConfigTab },
  { id: 'latency', label: 'Latency', Body: LatencyTab },
  { id: 'generateQuality', label: 'Generate quality', Body: GenerateQualityTab },
  { id: 'prompts', label: 'Prompts', Body: PromptsTab },
  { id: 'problemReports', label: 'Problem Reports', Body: ProblemReportsTab },
  { id: 'leadApplications', label: 'Applications', Body: LeadApplicationsTab },
  { id: 'demoSignups', label: 'Demo signups', Body: DemoSignupsTab },
] as const;

type SuperAdminTab = (typeof TABS)[number]['id'];

export function SuperAdminPage() {
  const [activeTab, setActiveTab] = useState<SuperAdminTab>('tenants');

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <PageHeader className="mb-6" title="Super Admin" description="Platform administration" />

      {/* Real tabs, as on Team Admin. This strip was ten buttons in a <nav>: no tablist, no
          selected state for assistive tech, no arrow keys, and no association between a tab and
          the panel it switches to — a screen reader reached ten unlabelled buttons and then,
          separately, a table. Its active tab was `text-brand-600` too, the brand fill used as
          text at 2.0:1 on the dark page. */}
      <Tabs.Root value={activeTab} onValueChange={(next) => setActiveTab(next as SuperAdminTab)}>
        {/* The bleed keeps the strip's rule and its scroll running to the edges of the page
            gutter rather than stopping inside it; ten tabs do not fit a phone. */}
        <Tabs.List className="mb-6 -mx-4 px-4 overflow-x-auto">
          {TABS.map(({ id, label }) => (
            <Tabs.Tab key={id} value={id} className="whitespace-nowrap">
              {label}
            </Tabs.Tab>
          ))}
          <Tabs.Indicator />
        </Tabs.List>

        {/* Mounted only while selected, as before: each tab owns queries, and ten tabs' worth of
            admin polling behind one visible table is not something this page ever paid for. */}
        {TABS.map(({ id, Body }) => (
          <Tabs.Panel key={id} value={id}>
            {activeTab === id && <Body />}
          </Tabs.Panel>
        ))}
      </Tabs.Root>
    </div>
  );
}
