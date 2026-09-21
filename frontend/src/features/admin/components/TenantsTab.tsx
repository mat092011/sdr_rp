import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { tenantApi, userApi } from '../../../api/gateway';
import type { Tenant } from '../../../types';
import { qk } from '../../../api/queryKeys';
import { STATIC_QUERY } from '../../../api/queryDefaults';
import { Spinner } from '../../../components/ui';
import { formatDate } from '../../../lib/format';
import { useTenant } from '../../../contexts/TenantContext';
import { PlanBadge, StatusBadge } from './shared';
import { NewTenantModal } from './NewTenantModal';
import { EditTenantModal } from './EditTenantModal';
import { TenantUsersModal } from './TenantUsersModal';
import { TenantAiKeysModal } from './TenantAiKeysModal';
import { DeleteTenantModal } from './DeleteTenantModal';

const PLATFORM_SLUG = 'platform';

export function TenantsTab() {
  const { t } = useTranslation('admin');
  const queryClient = useQueryClient();
  const { tenant: activeTenant, refresh } = useTenant();
  const [showNewModal, setShowNewModal] = useState(false);
  const [editingTenant, setEditingTenant] = useState<Tenant | null>(null);
  const [usersTenant, setUsersTenant] = useState<Tenant | null>(null);
  const [keysTenant, setKeysTenant] = useState<Tenant | null>(null);
  const [deletingTenant, setDeletingTenant] = useState<Tenant | null>(null);

  const { data: tenants = [], isLoading } = useQuery<Tenant[]>({
    queryKey: qk.tenants,
    queryFn: () => tenantApi.list(),
    ...STATIC_QUERY,
  });

  // Persistently switch the super-admin's own active tenant. null resets to platform.
  const switchMutation = useMutation({
    mutationFn: (tenantId: string | null) => userApi.switchTenant(tenantId),
    onSuccess: async () => {
      await queryClient.invalidateQueries();
      await refresh();
    },
  });

  // Open/close the tenant's access to the Train Prompts tab in Team Admin.
  // Sends the fully-merged settings so demoLimits/theme are preserved (the
  // backend replaces the whole settings JSONB rather than merging).
  const trainPromptsMutation = useMutation({
    mutationFn: ({ tenant, enabled }: { tenant: Tenant; enabled: boolean }) =>
      tenantApi.update(tenant.id, {
        settings: {
          ...(tenant.settings ?? {}),
          features: { ...(tenant.settings?.features ?? {}), trainPrompts: enabled },
        },
      }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: qk.tenants }),
  });

  const activeTenants = tenants.filter((t: Tenant) => t.isActive).length;
  const onPlatform = !activeTenant || activeTenant.slug === PLATFORM_SLUG;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4 px-4 py-3 rounded-xl border border-brand/20 bg-surface-input/40">
        <div className="text-sm">
          <span className="text-content-muted">Active workspace: </span>
          <span className="font-medium text-content-primary">{activeTenant?.name ?? '—'}</span>
          {onPlatform && <span className="ml-2 text-xs text-content-faint">(platform)</span>}
        </div>
        {!onPlatform && (
          <button
            onClick={() => switchMutation.mutate(null)}
            disabled={switchMutation.isPending}
            className="text-xs font-medium px-3 py-1.5 rounded-lg border border-brand/30 text-brand hover:bg-brand/10 disabled:opacity-50"
          >
            Return to platform
          </button>
        )}
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div className="grid grid-cols-3 gap-2 sm:flex sm:gap-6">
          <div className="bg-surface-card border border-brand/15 rounded-xl px-3 sm:px-5 py-3">
            <p className="text-xs text-content-muted">Total tenants</p>
            <p className="text-2xl font-bold text-content-primary">{tenants.length}</p>
          </div>
          <div className="bg-surface-card border border-brand/15 rounded-xl px-3 sm:px-5 py-3">
            <p className="text-xs text-content-muted">Active</p>
            <p className="text-2xl font-bold text-success-on">{activeTenants}</p>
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
          <table className="w-full min-w-[700px] text-sm">
            <thead className="bg-surface-input/60 border-b border-brand/15">
              <tr>
                <th className="text-left px-4 py-3 font-medium text-content-muted">Name</th>
                <th className="text-left px-4 py-3 font-medium text-content-muted">Slug</th>
                <th className="text-left px-4 py-3 font-medium text-content-muted">Plan</th>
                <th className="text-left px-4 py-3 font-medium text-content-muted">Status</th>
                <th className="text-left px-4 py-3 font-medium text-content-muted">Users</th>
                <th className="text-left px-4 py-3 font-medium text-content-muted">Train Prompts</th>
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
                  <td className="px-4 py-3 text-content-muted text-xs">
                    {Array.isArray((tenant as unknown as { users: { count: number }[] }).users)
                      ? (tenant as unknown as { users: { count: number }[] }).users[0]?.count ?? 0
                      : '—'}{' '}
                    / {tenant.maxUsers}
                  </td>
                  <td className="px-4 py-3">
                    {(() => {
                      const enabled = tenant.settings?.features?.trainPrompts === true;
                      return (
                        <button
                          type="button"
                          onClick={() => trainPromptsMutation.mutate({ tenant, enabled: !enabled })}
                          disabled={trainPromptsMutation.isPending}
                          title={enabled ? 'Train Prompts visible to this tenant' : 'Train Prompts hidden from this tenant'}
                          aria-label="Toggle Train Prompts access"
                          className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 disabled:opacity-50 ${enabled ? 'bg-brand-600' : 'bg-content-faint/50'}`}
                        >
                          <span className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ${enabled ? 'translate-x-5' : 'translate-x-0'}`} />
                        </button>
                      );
                    })()}
                  </td>
                  <td className="px-4 py-3 text-content-muted">{formatDate(tenant.createdAt)}</td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-1">
                      {tenant.id === activeTenant?.id ? (
                        <span className="text-xs font-medium px-2.5 py-1 rounded-lg border border-brand/40 text-brand bg-brand/10">Active</span>
                      ) : (
                        <button onClick={() => switchMutation.mutate(tenant.id)} disabled={switchMutation.isPending} className="text-xs font-medium px-2.5 py-1 rounded-lg border border-brand/20 text-content-secondary hover:bg-brand/10 disabled:opacity-50">Switch</button>
                      )}
                      <button onClick={() => setUsersTenant(tenant)} className="text-xs font-medium px-2.5 py-1 rounded-lg border border-brand/20 text-content-secondary hover:bg-brand/10">Users</button>
                      <button
                        onClick={() => setKeysTenant(tenant)}
                        title={tenant.ttsFallingBack ? t('superAdmin.keys.fallbackBadge.hint') : undefined}
                        className={`text-xs font-medium px-2.5 py-1 rounded-lg border ${tenant.ttsFallingBack ? 'border-warning-border text-warning-on bg-warning-surface hover:bg-warning-surface' : 'border-brand/20 text-content-secondary hover:bg-brand/10'}`}
                      >
                        {/* E8: without this the only symptom of a dead primary engine is "the old voice, and slow". */}
                        {tenant.ttsFallingBack ? `⚠ ${t('superAdmin.keys.fallbackBadge.label')}` : 'Keys'}
                      </button>
                      <button onClick={() => setEditingTenant(tenant)} className="text-xs font-medium px-2.5 py-1 rounded-lg border border-brand/20 text-content-secondary hover:bg-brand/10">Edit</button>
                      {tenant.slug !== PLATFORM_SLUG && (
                        <button onClick={() => setDeletingTenant(tenant)} className="text-xs font-medium px-2.5 py-1 rounded-lg border border-danger-border text-danger-on hover:bg-danger-surface">Delete</button>
                      )}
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
      {deletingTenant && <DeleteTenantModal tenant={deletingTenant} onClose={() => setDeletingTenant(null)} />}
    </div>
  );
}
