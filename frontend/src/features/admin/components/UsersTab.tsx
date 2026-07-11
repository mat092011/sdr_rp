import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { tenantApi } from '../../../api/gateway';
import type { Tenant, User } from '../../../types';
import { qk } from '../../../api/queryKeys';
import { ADMIN_LIVE_QUERY, STATIC_QUERY } from '../../../api/queryDefaults';
import { PlanBadge, StatusBadge } from './shared';
import { AssignUserModal } from './AssignUserModal';
import { EditUserModal } from './EditUserModal';
import { InviteUserGlobalModal } from './InviteUserGlobalModal';

export type UserWithTenant = User & {
  tenantId: string | null;
  tenantName: string | null;
  tenantSlug: string | null;
  tenantPlan: string | null;
  isOrphaned?: boolean;
};

export function UsersTab() {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const [tenantFilter, setTenantFilter] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [assigningUser, setAssigningUser] = useState<UserWithTenant | null>(null);
  const [editingUser, setEditingUser] = useState<UserWithTenant | null>(null);
  const [showInviteModal, setShowInviteModal] = useState(false);

  const { data: tenants = [] } = useQuery<Tenant[]>({
    queryKey: qk.tenants,
    queryFn: () => tenantApi.list(),
    ...STATIC_QUERY,
  });

  const { data: allUsers = [], isLoading } = useQuery({
    queryKey: qk.adminUsers,
    queryFn: () => tenantApi.listAllUsers(),
    ...ADMIN_LIVE_QUERY,
  });

  const filtered = useMemo(() => {
    return (allUsers as UserWithTenant[]).filter((u) => {
      if (tenantFilter && u.tenantId !== tenantFilter) return false;
      if (roleFilter && u.role !== roleFilter) return false;
      if (search) {
        const q = search.toLowerCase();
        return (
          u.email.toLowerCase().includes(q) ||
          (u.fullName ?? '').toLowerCase().includes(q) ||
          (u.tenantName ?? '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [allUsers, search, tenantFilter, roleFilter]);

  const toggleMutation = useMutation({
    mutationFn: ({ tenantId, userId, isActive }: { tenantId: string; userId: string; isActive: boolean }) =>
      tenantApi.updateUser(tenantId, userId, { isActive }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: qk.adminUsers }),
  });

  const roleMutation = useMutation({
    mutationFn: ({ tenantId, userId, role }: { tenantId: string; userId: string; role: string }) =>
      tenantApi.updateUser(tenantId, userId, { role }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: qk.adminUsers }),
  });

  return (
    <div>
      <div className="flex items-center gap-3 mb-5">
        <div className="relative flex-1 max-w-xs">
          <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('admin.users.search')}
            className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
          />
        </div>
        <select value={tenantFilter} onChange={(e) => setTenantFilter(e.target.value)} className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 bg-white">
          <option value="">{t('admin.users.allTenants')}</option>
          {tenants.map((tt) => <option key={tt.id} value={tt.id}>{tt.name}</option>)}
        </select>
        <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 bg-white">
          <option value="">{t('admin.users.allRoles')}</option>
          <option value="superadmin">Super Admin</option>
          <option value="owner">Owner</option>
          <option value="admin">Admin</option>
          <option value="user">User</option>
        </select>
        <span className="text-sm text-gray-400 whitespace-nowrap">{t('admin.users.userCount', { count: filtered.length })}</span>
        <button
          onClick={() => setShowInviteModal(true)}
          disabled={tenants.length === 0}
          className="inline-flex items-center gap-2 px-4 py-2 bg-brand-600 text-white text-sm font-medium rounded-lg hover:bg-brand-700 disabled:opacity-50 whitespace-nowrap ml-auto"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
          {t('admin.users.inviteUser')}
        </button>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16"><div className="w-6 h-6 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" /></div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16 text-sm text-gray-500">{t('admin.users.noUsersMatch')}</div>
      ) : (
        <div className="bg-gray-900 rounded-xl border border-gray-700 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-800 border-b border-gray-700">
              <tr>
                <th className="text-left px-4 py-3 font-medium text-gray-400">{t('admin.users.colName')}</th>
                <th className="text-left px-4 py-3 font-medium text-gray-400">{t('admin.users.colEmail')}</th>
                <th className="text-left px-4 py-3 font-medium text-gray-400">{t('admin.users.colTenant')}</th>
                <th className="text-left px-4 py-3 font-medium text-gray-400">{t('admin.users.colRole')}</th>
                <th className="text-left px-4 py-3 font-medium text-gray-400">{t('admin.users.colStatus')}</th>
                <th className="text-left px-4 py-3 font-medium text-gray-400">{t('admin.users.colLastSeen')}</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-700/50">
              {filtered.map((user: UserWithTenant) => (
                <tr key={user.id} className={`hover:bg-gray-800/40 ${user.isOrphaned ? 'opacity-60' : ''}`}>
                  <td className="px-4 py-3 font-medium text-white">{user.fullName ?? '—'}</td>
                  <td className="px-4 py-3 text-gray-300 text-xs">{user.email}</td>
                  <td className="px-4 py-3">
                    {user.isOrphaned ? (
                      <span className="text-xs text-amber-600 font-medium bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">{t('admin.users.noTenant')}</span>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <span className="text-gray-200 text-xs">{user.tenantName ?? '—'}</span>
                        {user.tenantPlan && <PlanBadge plan={user.tenantPlan} />}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {user.isOrphaned ? (
                      <span className="text-xs text-gray-400">—</span>
                    ) : (
                      <select
                        value={user.role}
                        onChange={(e) => user.tenantId && roleMutation.mutate({ tenantId: user.tenantId, userId: user.id, role: e.target.value })}
                        className="text-xs border border-gray-200 rounded px-2 py-1 focus:outline-none focus:ring-1 focus:ring-brand-500 bg-white"
                      >
                        <option value="user">user</option>
                        <option value="admin">admin</option>
                        <option value="owner">owner</option>
                        <option value="superadmin">superadmin</option>
                      </select>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {user.isOrphaned
                      ? <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-700">{t('admin.users.authOnly')}</span>
                      : <StatusBadge active={user.isActive} />
                    }
                  </td>
                  <td className="px-4 py-3 text-gray-400 text-xs">
                    {user.lastSeenAt ? new Date(user.lastSeenAt).toLocaleDateString() : t('admin.users.never')}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-1">
                      {user.isOrphaned ? (
                        <button
                          onClick={() => setAssigningUser(user)}
                          className="text-xs font-medium px-2.5 py-1 rounded-lg border border-brand-500 text-brand-400 hover:bg-brand-900/30 transition-colors"
                        >
                          {t('admin.users.assign')}
                        </button>
                      ) : user.tenantId ? (
                        <>
                          <button
                            onClick={() => setEditingUser(user)}
                            className="text-xs font-medium px-2.5 py-1 rounded-lg border border-gray-600 text-gray-300 hover:bg-gray-700"
                          >
                            {t('admin.users.edit')}
                          </button>
                          <button
                            onClick={() => toggleMutation.mutate({ tenantId: user.tenantId!, userId: user.id, isActive: !user.isActive })}
                            className={`text-xs font-medium px-2.5 py-1 rounded-lg border transition-colors ${user.isActive ? 'border-red-400 text-red-400 hover:bg-red-900/30' : 'border-green-400 text-green-400 hover:bg-green-900/30'}`}
                          >
                            {user.isActive ? t('admin.users.deactivate') : t('admin.users.activate')}
                          </button>
                        </>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {assigningUser && (
        <AssignUserModal
          user={assigningUser}
          tenants={tenants}
          onClose={() => setAssigningUser(null)}
        />
      )}

      {editingUser && editingUser.tenantId && (
        <EditUserModal
          user={editingUser as unknown as User}
          tenantId={editingUser.tenantId}
          onClose={() => setEditingUser(null)}
        />
      )}

      {showInviteModal && (
        <InviteUserGlobalModal
          tenants={tenants}
          onClose={() => setShowInviteModal(false)}
        />
      )}
    </div>
  );
}
