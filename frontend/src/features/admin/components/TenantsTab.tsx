import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { tenantApi } from '../../../api/gateway';
import type { Tenant } from '../../../types';
import { qk } from '../../../api/queryKeys';
import { STATIC_QUERY } from '../../../api/queryDefaults';
import { PlanBadge, StatusBadge } from './shared';
import { NewTenantModal } from './NewTenantModal';
import { EditTenantModal } from './EditTenantModal';
import { TenantUsersModal } from './TenantUsersModal';
import { TenantAiKeysModal } from './TenantAiKeysModal';

export function TenantsTab() {
  const { t } = useTranslation();
  const [showNewModal, setShowNewModal] = useState(false);
  const [editingTenant, setEditingTenant] = useState<Tenant | null>(null);
  const [usersTenant, setUsersTenant] = useState<Tenant | null>(null);
  const [keysTenant, setKeysTenant] = useState<Tenant | null>(null);

  const { data: tenants = [], isLoading } = useQuery<Tenant[]>({
    queryKey: qk.tenants,
    queryFn: () => tenantApi.list(),
    ...STATIC_QUERY,
  });

  const activeTenants = tenants.filter((t: Tenant) => t.isActive).length;

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div className="flex gap-6">
          <div className="bg-gray-900 border border-gray-700 rounded-xl px-5 py-3">
            <p className="text-xs text-gray-400">{t('admin.tenants.totalTenants')}</p>
            <p className="text-2xl font-bold text-white">{tenants.length}</p>
          </div>
          <div className="bg-gray-900 border border-gray-700 rounded-xl px-5 py-3">
            <p className="text-xs text-gray-400">{t('admin.tenants.active')}</p>
            <p className="text-2xl font-bold text-green-400">{activeTenants}</p>
          </div>
          <div className="bg-gray-900 border border-gray-700 rounded-xl px-5 py-3">
            <p className="text-xs text-gray-400">{t('admin.tenants.inactive')}</p>
            <p className="text-2xl font-bold text-gray-500">{tenants.length - activeTenants}</p>
          </div>
        </div>
        <button
          onClick={() => setShowNewModal(true)}
          className="inline-flex items-center gap-2 px-4 py-2 bg-brand-600 text-white text-sm font-medium rounded-lg hover:bg-brand-700"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
          {t('admin.tenants.newTenant')}
        </button>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16"><div className="w-6 h-6 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" /></div>
      ) : tenants.length === 0 ? (
        <div className="text-center py-16 text-sm text-gray-500">{t('admin.tenants.noTenants')}</div>
      ) : (
        <div className="bg-gray-900 rounded-xl border border-gray-700 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-800 border-b border-gray-700">
              <tr>
                <th className="text-left px-4 py-3 font-medium text-gray-400">{t('admin.tenants.colName')}</th>
                <th className="text-left px-4 py-3 font-medium text-gray-400">{t('admin.tenants.colSlug')}</th>
                <th className="text-left px-4 py-3 font-medium text-gray-400">{t('admin.tenants.colPlan')}</th>
                <th className="text-left px-4 py-3 font-medium text-gray-400">{t('admin.tenants.colStatus')}</th>
                <th className="text-left px-4 py-3 font-medium text-gray-400">{t('admin.tenants.colProvider')}</th>
                <th className="text-left px-4 py-3 font-medium text-gray-400">{t('admin.tenants.colUsers')}</th>
                <th className="text-left px-4 py-3 font-medium text-gray-400">{t('admin.tenants.colCreated')}</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-700/50">
              {tenants.map((tenant: Tenant) => (
                <tr key={tenant.id} className="hover:bg-gray-800/40">
                  <td className="px-4 py-3 font-medium text-white">{tenant.name}</td>
                  <td className="px-4 py-3 text-gray-400 font-mono text-xs">{tenant.slug}</td>
                  <td className="px-4 py-3"><PlanBadge plan={tenant.plan} /></td>
                  <td className="px-4 py-3"><StatusBadge active={tenant.isActive} /></td>
                  <td className="px-4 py-3 text-gray-400 capitalize">{tenant.aiProvider}</td>
                  <td className="px-4 py-3 text-gray-400 text-xs">
                    {Array.isArray((tenant as unknown as { users: { count: number }[] }).users)
                      ? (tenant as unknown as { users: { count: number }[] }).users[0]?.count ?? 0
                      : '—'}{' '}
                    / {tenant.maxUsers}
                  </td>
                  <td className="px-4 py-3 text-gray-400">{new Date(tenant.createdAt).toLocaleDateString()}</td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-1">
                      <button onClick={() => setUsersTenant(tenant)} className="text-xs font-medium px-2.5 py-1 rounded-lg border border-gray-600 text-gray-300 hover:bg-gray-700">{t('admin.tenants.actionUsers')}</button>
                      <button onClick={() => setKeysTenant(tenant)} className="text-xs font-medium px-2.5 py-1 rounded-lg border border-gray-600 text-gray-300 hover:bg-gray-700">{t('admin.tenants.actionKeys')}</button>
                      <button onClick={() => setEditingTenant(tenant)} className="text-xs font-medium px-2.5 py-1 rounded-lg border border-gray-600 text-gray-300 hover:bg-gray-700">{t('admin.tenants.actionEdit')}</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showNewModal && <NewTenantModal onClose={() => setShowNewModal(false)} />}
      {editingTenant && <EditTenantModal tenant={editingTenant} onClose={() => setEditingTenant(null)} />}
      {usersTenant && <TenantUsersModal tenant={usersTenant} onClose={() => setUsersTenant(null)} />}
      {keysTenant && <TenantAiKeysModal tenant={keysTenant} onClose={() => setKeysTenant(null)} />}
    </div>
  );
}
