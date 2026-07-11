import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { tenantApi } from '../../../api/gateway';
import type { TenantPlan, AiProvider } from '../../../types';

interface NewTenantForm {
  name: string;
  slug: string;
  plan: TenantPlan;
  ownerEmail: string;
  ownerName: string;
  maxUsers: number;
  aiProvider: AiProvider;
}

export function NewTenantModal({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const [form, setForm] = useState<NewTenantForm>({
    name: '',
    slug: '',
    plan: 'demo',
    ownerEmail: '',
    ownerName: '',
    maxUsers: 5,
    aiProvider: 'openai',
  });
  const [error, setError] = useState<string | null>(null);

  const set = <K extends keyof NewTenantForm>(key: K, value: NewTenantForm[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const autoSlug = (name: string) =>
    name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  const mutation = useMutation({
    mutationFn: () => tenantApi.create({ ...form }),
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
          <h2 className="text-lg font-semibold text-gray-900">{t('admin.tenants.newTenantTitle')}</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
        </div>

        {error && <div className="mb-4 bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-sm text-red-700">{error}</div>}

        <form onSubmit={(e) => { e.preventDefault(); setError(null); mutation.mutate(); }} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">{t('admin.tenants.companyName')}</label>
              <input type="text" required value={form.name} onChange={(e) => { set('name', e.target.value); if (!form.slug) set('slug', autoSlug(e.target.value)); }} placeholder={t('admin.tenants.companyPlaceholder')} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500" />
            </div>
            <div className="col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">{t('admin.tenants.slug')}</label>
              <input type="text" required value={form.slug} onChange={(e) => set('slug', e.target.value)} placeholder={t('admin.tenants.slugPlaceholder')} pattern="[a-z0-9\-]+" className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-brand-500" />
              <p className="text-xs text-gray-400 mt-1">{t('admin.tenants.slugHint')}</p>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">{t('admin.tenants.plan')}</label>
              <select value={form.plan} onChange={(e) => set('plan', e.target.value as TenantPlan)} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500">
                <option value="demo">Demo</option>
                <option value="starter">Starter</option>
                <option value="pro">Pro</option>
                <option value="enterprise">Enterprise</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">{t('admin.tenants.maxUsers')}</label>
              <input type="number" min={1} max={500} value={form.maxUsers} onChange={(e) => set('maxUsers', Number(e.target.value))} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500" />
            </div>
            <div className="col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">{t('admin.tenants.aiProvider')}</label>
              <select value={form.aiProvider} onChange={(e) => set('aiProvider', e.target.value as AiProvider)} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500">
                <option value="openai">OpenAI</option>
                <option value="gemini">Google Gemini</option>
                <option value="anthropic">Anthropic</option>
              </select>
            </div>
          </div>

          <div className="border-t border-gray-100 pt-4">
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">{t('admin.tenants.ownerAccount')}</p>
            <div className="space-y-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">{t('admin.tenants.ownerName')}</label>
                <input type="text" required value={form.ownerName} onChange={(e) => set('ownerName', e.target.value)} placeholder={t('admin.tenants.ownerNamePlaceholder')} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">{t('admin.tenants.ownerEmail')}</label>
                <input type="email" required value={form.ownerEmail} onChange={(e) => set('ownerEmail', e.target.value)} placeholder={t('admin.tenants.ownerEmailPlaceholder')} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500" />
              </div>
            </div>
          </div>

          <div className="flex gap-3 pt-2">
            <button type="button" onClick={onClose} className="flex-1 px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50">{t('common.cancel')}</button>
            <button type="submit" disabled={mutation.isPending} className="flex-1 px-4 py-2 text-sm font-medium text-white bg-brand-600 rounded-lg hover:bg-brand-700 disabled:opacity-50">
              {mutation.isPending ? t('admin.tenants.creating') : t('admin.tenants.createTenant')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
