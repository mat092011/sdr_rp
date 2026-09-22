import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { tenantApi, userApi } from '../../../api/gateway';
import type { Tenant } from '../../../types';
import { qk } from '../../../api/queryKeys';
import { STATIC_QUERY } from '../../../api/queryDefaults';
import { Button, Spinner } from '../../../components/ui';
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
          <Button variant="secondary" size="sm" onClick={() => switchMutation.mutate(null)} disabled={switchMutation.isPending}>
            Return to platform
          </Button>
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
        <Button className="self-start whitespace-nowrap sm:self-auto" onClick={() => setShowNewModal(true)}>
          <svg className="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          New Tenant
        </Button>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16"><Spinner /></div>
      ) : tenants.length === 0 ? (
        <div className="text-center py-16 text-sm text-content-faint">No tenants yet. Create the first one.</div>
      ) : (
        <div className="bg-surface-card rounded-xl border border-brand/15 overflow-x-auto">
          <table className="w-full min-w-[700px] text-sm">
            <thead className="bg-surface-input/60 border-b border-brand/15">
              {/* `scope="col"` is what ties a cell to its heading; without it a screen reader
                  reading across a row announces eight bare values. The actions column had no
                  heading text at all, so it also had nothing to announce. */}
              <tr>
                {['Name', 'Slug', 'Plan', 'Status', 'Users', 'Train Prompts', 'Created'].map((heading) => (
                  <th key={heading} scope="col" className="text-left px-4 py-3 font-medium text-content-muted">
                    {heading}
                  </th>
                ))}
                <th scope="col" className="px-4 py-3">
                  <span className="sr-only">Actions</span>
                </th>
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
                          role="switch"
                          aria-checked={enabled}
                          // Named per tenant: eight rows of "Toggle Train Prompts access" is eight
                          // switches a screen reader cannot tell apart, and this one writes to a
                          // specific tenant's settings.
                          aria-label={`Train Prompts access for ${tenant.name}`}
                          className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 disabled:opacity-50 ${enabled ? 'bg-brand-600' : 'bg-content-faint/50'}`}
                        >
                          <span className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ${enabled ? 'translate-x-5' : 'translate-x-0'}`} />
                        </button>
                      );
                    })()}
                  </td>
                  <td className="px-4 py-3 text-content-muted">{formatDate(tenant.createdAt)}</td>
                  <td className="px-4 py-3 text-right">
                    {/* Every accessible name here carries the tenant. Eight rows of "Switch",
                        "Users", "Keys", "Edit", "Delete" is forty controls with five names between
                        them, and the only thing saying which tenant you are about to delete is the
                        row your eye is on. Each name still contains its visible label, which is
                        what keeps voice control able to say "click Delete" (WCAG 2.5.3). */}
                    <div className="flex items-center justify-end gap-1">
                      {tenant.id === activeTenant?.id ? (
                        // "Active" also labels the Status column, where it means the tenant is
                        // enabled rather than that it is the one you are working in.
                        <span className="text-xs font-medium px-2.5 py-1 rounded-lg border border-brand/40 text-brand bg-brand/10">
                          Active<span className="sr-only"> workspace</span>
                        </span>
                      ) : (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => switchMutation.mutate(tenant.id)}
                          disabled={switchMutation.isPending}
                          aria-label={`Switch to ${tenant.name}`}
                        >
                          Switch
                        </Button>
                      )}
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setUsersTenant(tenant)}
                        aria-label={`Users in ${tenant.name}`}
                      >
                        Users
                      </Button>
                      {/* E8: without this the only symptom of a dead primary engine is "the old
                          voice, and slow". Which is why the warning could not stay in `title` and a
                          bare ⚠ — a tooltip is pointer-only, so for anyone on a keyboard, a touch
                          screen or a screen reader the flagged row and a normal one read alike. */}
                      <Button
                        variant={tenant.ttsFallingBack ? 'warning' : 'secondary'}
                        size="sm"
                        onClick={() => setKeysTenant(tenant)}
                        title={
                          tenant.ttsFallingBack
                            ? 'HD voice engine fell back to Standard in the last hour — open Keys to check the credential.'
                            : undefined
                        }
                        aria-label={
                          tenant.ttsFallingBack
                            ? `Keys for ${tenant.name} — HD voice engine fell back to Standard in the last hour`
                            : `Keys for ${tenant.name}`
                        }
                      >
                        {tenant.ttsFallingBack && <span aria-hidden="true">⚠</span>}
                        Keys
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setEditingTenant(tenant)}
                        aria-label={`Edit ${tenant.name}`}
                      >
                        Edit
                      </Button>
                      {tenant.slug !== PLATFORM_SLUG && (
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() => setDeletingTenant(tenant)}
                          aria-label={`Delete ${tenant.name}`}
                        >
                          Delete
                        </Button>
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
