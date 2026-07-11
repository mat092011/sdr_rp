import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { tenantApi } from '../../../api/gateway';
import type { Tenant, User } from '../../../types';
import { StatusBadge } from './shared';
import { EditUserModal } from './EditUserModal';

function InviteUserModal({ tenantId, onClose }: { tenantId: string; onClose: () => void }) {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState('user');
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () => tenantApi.inviteUser(tenantId, { email, fullName, role }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['tenant-users', tenantId] });
      onClose();
    },
    onError: (err: Error) => setError(err.message),
  });

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-xl max-w-md w-full mx-4 p-6" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-semibold text-gray-900">{t('admin.invite.title')}</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
        </div>

        {error && <div className="mb-4 bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-sm text-red-700">{error}</div>}

        <form onSubmit={(e) => { e.preventDefault(); setError(null); mutation.mutate(); }} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">{t('admin.invite.fullName')}</label>
            <input type="text" required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder={t('admin.invite.fullNamePlaceholder')} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">{t('admin.invite.email')}</label>
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t('admin.invite.emailPlaceholder')} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">{t('admin.invite.role')}</label>
            <select value={role} onChange={(e) => setRole(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500">
              <option value="user">User</option>
              <option value="admin">Admin</option>
              <option value="owner">Owner</option>
              <option value="superadmin">Super Admin</option>
            </select>
          </div>
          <div className="flex gap-3 pt-2">
            <button type="button" onClick={onClose} className="flex-1 px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50">{t('common.cancel')}</button>
            <button type="submit" disabled={mutation.isPending} className="flex-1 px-4 py-2 text-sm font-medium text-white bg-brand-600 rounded-lg hover:bg-brand-700 disabled:opacity-50">
              {mutation.isPending ? t('admin.invite.inviting') : t('admin.invite.sendInvite')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function TenantUsersModal({ tenant, onClose }: { tenant: Tenant; onClose: () => void }) {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const [showInvite, setShowInvite] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);

  const { data: users = [], isLoading } = useQuery({
    queryKey: ['tenant-users', tenant.id],
    queryFn: () => tenantApi.getUsers(tenant.id),
  });

  const toggleMutation = useMutation({
    mutationFn: ({ userId, isActive }: { userId: string; isActive: boolean }) =>
      tenantApi.updateUser(tenant.id, userId, { isActive }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['tenant-users', tenant.id] }),
  });

  const roleMutation = useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: string }) =>
      tenantApi.updateUser(tenant.id, userId, { role }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['tenant-users', tenant.id] }),
  });

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" onClick={onClose}>
        <div className="bg-white rounded-2xl shadow-xl w-full max-w-3xl mx-4 p-6 max-h-[85vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
          <div className="flex items-center justify-between mb-4 flex-shrink-0">
            <div>
              <h2 className="text-lg font-semibold text-gray-900">{t('admin.tenantUsers.title', { name: tenant.name })}</h2>
              <p className="text-xs text-gray-500 mt-0.5">{t('admin.tenantUsers.seats', { used: users.length, max: tenant.maxUsers })}</p>
            </div>
            <div className="flex items-center gap-2">
              <button onClick={() => setShowInvite(true)} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-brand-600 rounded-lg hover:bg-brand-700">
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
                {t('admin.tenantUsers.invite')}
              </button>
              <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
            </div>
          </div>

          <div className="overflow-y-auto flex-1">
            {isLoading ? (
              <div className="flex justify-center py-12"><div className="w-6 h-6 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" /></div>
            ) : users.length === 0 ? (
              <div className="text-center py-12 text-sm text-gray-500">{t('admin.tenantUsers.noUsers')}</div>
            ) : (
              <table className="w-full text-sm">
                <thead className="bg-gray-50 border-b border-gray-200 sticky top-0">
                  <tr>
                    <th className="text-left px-4 py-3 font-medium text-gray-500">{t('admin.users.colName')}</th>
                    <th className="text-left px-4 py-3 font-medium text-gray-500">{t('admin.users.colEmail')}</th>
                    <th className="text-left px-4 py-3 font-medium text-gray-500">{t('admin.users.colRole')}</th>
                    <th className="text-left px-4 py-3 font-medium text-gray-500">{t('admin.users.colStatus')}</th>
                    <th className="text-left px-4 py-3 font-medium text-gray-500">{t('admin.users.colLastSeen')}</th>
                    <th className="px-4 py-3" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {users.map((user: User) => (
                    <tr key={user.id} className="hover:bg-gray-50">
                      <td className="px-4 py-3 font-medium text-gray-900">{user.fullName ?? '—'}</td>
                      <td className="px-4 py-3 text-gray-600 text-xs">{user.email}</td>
                      <td className="px-4 py-3">
                        <select
                          value={user.role}
                          onChange={(e) => roleMutation.mutate({ userId: user.id, role: e.target.value })}
                          className="text-xs border border-gray-200 rounded px-2 py-1 focus:outline-none focus:ring-1 focus:ring-brand-500 bg-white"
                        >
                          <option value="user">user</option>
                          <option value="admin">admin</option>
                          <option value="owner">owner</option>
                          <option value="superadmin">superadmin</option>
                        </select>
                      </td>
                      <td className="px-4 py-3"><StatusBadge active={user.isActive} /></td>
                      <td className="px-4 py-3 text-gray-500 text-xs">
                        {user.lastSeenAt ? new Date(user.lastSeenAt).toLocaleDateString() : t('admin.users.never')}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => setEditingUser(user)}
                            className="text-xs font-medium px-2.5 py-1 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50"
                          >
                            {t('admin.users.edit')}
                          </button>
                          <button
                            onClick={() => toggleMutation.mutate({ userId: user.id, isActive: !user.isActive })}
                            className={`text-xs font-medium px-2.5 py-1 rounded-lg border transition-colors ${user.isActive ? 'border-red-200 text-red-600 hover:bg-red-50' : 'border-green-200 text-green-700 hover:bg-green-50'}`}
                          >
                            {user.isActive ? t('admin.users.deactivate') : t('admin.users.activate')}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      {showInvite && <InviteUserModal tenantId={tenant.id} onClose={() => setShowInvite(false)} />}
      {editingUser && <EditUserModal user={editingUser} tenantId={tenant.id} onClose={() => setEditingUser(null)} />}
    </>
  );
}
