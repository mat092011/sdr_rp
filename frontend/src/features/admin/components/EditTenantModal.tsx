import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { tenantApi } from '../../../api/gateway';
import type { Tenant, TenantPlan, AiProvider } from '../../../types';

export function EditTenantModal({ tenant, onClose }: { tenant: Tenant; onClose: () => void }) {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const [name, setName] = useState(tenant.name);
  const [slug, setSlug] = useState(tenant.slug);
  const [plan, setPlan] = useState<TenantPlan>(tenant.plan);
  const [isActive, setIsActive] = useState(tenant.isActive);
  const [demoExpiresAt, setDemoExpiresAt] = useState(tenant.demoExpiresAt ? tenant.demoExpiresAt.slice(0, 10) : '');
  const [maxUsers, setMaxUsers] = useState(tenant.maxUsers);
  const [aiProvider, setAiProvider] = useState<AiProvider>(tenant.aiProvider);
  const [about, setAbout] = useState(tenant.about ?? '');
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () =>
      tenantApi.update(tenant.id, {
        name,
        slug,
        plan,
        isActive,
        demoExpiresAt: demoExpiresAt ? new Date(demoExpiresAt).toISOString() : null,
        maxUsers,
        aiProvider,
        about: about.trim() || null,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['tenants'] });
      onClose();
    },
    onError: (err: Error) => setError(err.message),
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full mx-4 p-6 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">{t('admin.tenants.editTenantTitle')}</h2>
            <p className="text-sm text-gray-500 font-mono">{tenant.id.slice(0, 8)}…</p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
        </div>

        {error && <div className="mb-4 bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-sm text-red-700">{error}</div>}

        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">{t('admin.tenants.companyName')}</label>
              <input type="text" value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500" />
            </div>
            <div className="col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">{t('admin.tenants.slug')}</label>
              <input type="text" value={slug} onChange={(e) => setSlug(e.target.value)} pattern="[a-z0-9\-]+" className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-brand-500" />
              <p className="text-xs text-amber-600 mt-1">{t('admin.tenants.slugWarning')}</p>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">{t('admin.tenants.plan')}</label>
              <select value={plan} onChange={(e) => setPlan(e.target.value as TenantPlan)} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500">
                <option value="demo">Demo</option>
                <option value="starter">Starter</option>
                <option value="pro">Pro</option>
                <option value="enterprise">Enterprise</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">{t('admin.tenants.maxUsers')}</label>
              <input type="number" min={1} max={500} value={maxUsers} onChange={(e) => setMaxUsers(Number(e.target.value))} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500" />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">{t('admin.tenants.aiProvider')}</label>
            <select value={aiProvider} onChange={(e) => setAiProvider(e.target.value as AiProvider)} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500">
              <option value="openai">OpenAI</option>
              <option value="gemini">Google Gemini</option>
              <option value="anthropic">Anthropic</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">{t('admin.tenants.demoExpiry')}</label>
            <input type="date" value={demoExpiresAt} onChange={(e) => setDemoExpiresAt(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500" />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">{t('admin.tenants.aboutOrganisation')}</label>
            <textarea rows={4} value={about} onChange={(e) => setAbout(e.target.value)} placeholder={t('admin.tenants.aboutOrgPlaceholder')} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 resize-none" />
          </div>

          <div className="flex items-center justify-between py-2">
            <div>
              <p className="text-sm font-medium text-gray-700">{t('admin.tenants.activeToggle')}</p>
              <p className="text-xs text-gray-500">{t('admin.tenants.activeToggleDesc')}</p>
            </div>
            <button type="button" onClick={() => setIsActive((v) => !v)} className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ${isActive ? 'bg-brand-600' : 'bg-gray-200'}`}>
              <span className={`inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ${isActive ? 'translate-x-5' : 'translate-x-0'}`} />
            </button>
          </div>

          <div className="flex gap-3 pt-2">
            <button type="button" onClick={onClose} className="flex-1 px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50">{t('common.cancel')}</button>
            <button onClick={() => mutation.mutate()} disabled={mutation.isPending} className="flex-1 px-4 py-2 text-sm font-medium text-white bg-brand-600 rounded-lg hover:bg-brand-700 disabled:opacity-50">
              {mutation.isPending ? t('admin.keys.saving') : t('admin.tenants.saveChanges')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
