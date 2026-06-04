import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { tenantApi } from '../../../api/gateway';
import type { Tenant } from '../../../types';
import { qk } from '../../../api/queryKeys';
import { STATIC_QUERY } from '../../../api/queryDefaults';
import { Spinner } from '../../../components/ui';
import { formatDate } from '../../../lib/format';
import { PlanBadge, StatusBadge } from './shared';
import { NewTenantModal } from './NewTenantModal';
import { EditTenantModal } from './EditTenantModal';
import { TenantUsersModal } from './TenantUsersModal';
import { TenantAiKeysModal } from './TenantAiKeysModal';

export function TenantsTab() {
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
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div className="grid grid-cols-3 gap-2 sm:flex sm:gap-6">
          <div className="bg-surface-card border border-brand/15 rounded-xl px-3 sm:px-5 py-3">
            <p className="text-xs text-content-muted">Total tenants</p>
            <p className="text-2xl font-bold text-content-primary">{tenants.length}</p>
          </div>
          <div className="bg-surface-card border border-brand/15 rounded-xl px-3 sm:px-5 py-3">
            <p className="text-xs text-content-muted">Active</p>
            <p className="text-2xl font-bold text-green-400">{activeTenants}</p>
          </div>
          <div className="bg-surface-card border border-brand/15 rounded-xl px-3 sm:px-5 py-3">
            <p className="text-xs text-content-muted">Inactive</p>
            <p className="text-2xl font-bold text-content-faint">{tenants.length - activeTenants}</p>
          </div>
        </div>
        <button
          onClick={() => setShowNewModal(true)}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-brand-600 text-white text-sm font-medium rounded-lg hover:bg-brand-700 whitespace-nowrap self-start sm:self-auto"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
          New Tenant
        </button>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16"><Spinner /></div>
      ) : tenants.length === 0 ? (
        <div className="text-center py-16 text-sm text-content-faint">No tenants yet. Create the first one.</div>
      ) : (
        <div className="bg-surface-card rounded-xl border border-brand/15 overflow-x-auto">
          <table className="w-full min-w-[820px] text-sm">
            <thead className="bg-surface-input/60 border-b border-brand/15">
              <tr>
                <th className="text-left px-4 py-3 font-medium text-content-muted">Name</th>
                <th className="text-left px-4 py-3 font-medium text-content-muted">Slug</th>
                <th className="text-left px-4 py-3 font-medium text-content-muted">Plan</th>
                <th className="text-left px-4 py-3 font-medium text-content-muted">Status</th>
                <th className="text-left px-4 py-3 font-medium text-content-muted">Provider</th>
                <th className="text-left px-4 py-3 font-medium text-content-muted">Users</th>
                <th className="text-left px-4 py-3 font-medium text-content-muted">Created</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-brand/10">
              {tenants.map((tenant: Tenant) => (
                <tr key={tenant.id} className="hover:bg-brand/5">
                  <td className="px-4 py-3 font-medium text-content-primary">{tenant.name}</td>
                  <td className="px-4 py-3 text-content-muted font-mono text-xs">{tenant.slug}</td>
                  <td className="px-4 py-3"><PlanBadge plan={tenant.plan} /></td>
                  <td className="px-4 py-3"><StatusBadge active={tenant.isActive} /></td>
                  <td className="px-4 py-3 text-content-muted capitalize">{tenant.aiProvider}</td>
                  <td className="px-4 py-3 text-content-muted text-xs">
                    {Array.isArray((tenant as unknown as { users: { count: number }[] }).users)
                      ? (tenant as unknown as { users: { count: number }[] }).users[0]?.count ?? 0
                      : '—'}{' '}
                    / {tenant.maxUsers}
                  </td>
                  <td className="px-4 py-3 text-content-muted">{formatDate(tenant.createdAt)}</td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-1">
                      <button onClick={() => setUsersTenant(tenant)} className="text-xs font-medium px-2.5 py-1 rounded-lg border border-brand/20 text-content-secondary hover:bg-brand/10">Users</button>
                      <button onClick={() => setKeysTenant(tenant)} className="text-xs font-medium px-2.5 py-1 rounded-lg border border-brand/20 text-content-secondary hover:bg-brand/10">Keys</button>
                      <button onClick={() => setEditingTenant(tenant)} className="text-xs font-medium px-2.5 py-1 rounded-lg border border-brand/20 text-content-secondary hover:bg-brand/10">Edit</button>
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
