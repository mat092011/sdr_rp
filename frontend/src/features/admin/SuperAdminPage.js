import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TenantsTab } from './components/TenantsTab';
import { UsersTab } from './components/UsersTab';
import { UsageTab } from './components/UsageTab';
import { GlobalPromptsTab } from './components/GlobalPromptsTab';
export function SuperAdminPage() {
    const [activeTab, setActiveTab] = useState('tenants');
    const { t } = useTranslation();
    const tabs = [
        { id: 'tenants', label: t('admin.tabs.tenants') },
        { id: 'users', label: t('admin.tabs.users') },
        { id: 'usage', label: t('admin.tabs.usage') },
        { id: 'prompts', label: t('admin.tabs.prompts') },
    ];
    return (_jsxs("div", { className: "max-w-7xl mx-auto px-4 py-8", children: [_jsxs("div", { className: "mb-6", children: [_jsx("h1", { className: "text-2xl font-bold text-white", children: t('admin.superAdmin') }), _jsx("p", { className: "text-sm text-gray-400 mt-1", children: t('admin.platformAdmin') })] }), _jsx("div", { className: "border-b border-gray-700 mb-6", children: _jsx("nav", { className: "flex gap-6", children: tabs.map((tabItem) => (_jsx("button", { onClick: () => setActiveTab(tabItem.id), className: `pb-3 text-sm font-medium border-b-2 transition-colors ${activeTab === tabItem.id ? 'border-brand-600 text-brand-600' : 'border-transparent text-gray-400 hover:text-white'}`, children: tabItem.label }, tabItem.id))) }) }), activeTab === 'tenants' && _jsx(TenantsTab, {}), activeTab === 'users' && _jsx(UsersTab, {}), activeTab === 'usage' && _jsx(UsageTab, {}), activeTab === 'prompts' && _jsx(GlobalPromptsTab, {})] }));
}
