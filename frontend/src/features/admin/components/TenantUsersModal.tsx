import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { tenantApi, userApi } from '../../../api/gateway';
import { qk } from '../../../api/queryKeys';
import { STATIC_QUERY } from '../../../api/queryDefaults';
import { Spinner, ConfirmDialog } from '../../../components/ui';
import { formatDate } from '../../../lib/format';
import { canEditUser } from '../../../lib/roles';
import type { Tenant, User, UserRole } from '../../../types';
import { StatusBadge } from './shared';
import { EditUserModal } from './EditUserModal';
import { InviteModal } from './InviteModal';
import { ConfirmSuperadminModal } from './ConfirmSuperadminModal';

export function TenantUsersModal({ tenant, onClose }: { tenant: Tenant; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [showInvite, setShowInvite] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [removingUser, setRemovingUser] = useState<User | null>(null);
  const [pendingSuperadmin, setPendingSuperadmin] = useState<User | null>(null);

  const { data: users = [], isLoading } = useQuery({
    queryKey: qk.tenantUsers(tenant.id),
    queryFn: () => tenantApi.getUsers(tenant.id),
  });

  // A user cannot change their own role or deactivate themselves (enforced server-side too).
  const { data: me } = useQuery({ queryKey: qk.me, queryFn: () => userApi.getMe(), ...STATIC_QUERY });

  const toggleMutation = useMutation({
    mutationFn: ({ userId, isActive }: { userId: string; isActive: boolean }) =>
      tenantApi.updateUser(tenant.id, userId, { isActive }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: qk.tenantUsers(tenant.id) }),
  });

  const roleMutation = useMutation({
    mutationFn: ({ userId, role, confirmSuperadmin }: { userId: string; role: string; confirmSuperadmin?: boolean }) =>
      tenantApi.updateUser(tenant.id, userId, { role, confirmSuperadmin }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: qk.tenantUsers(tenant.id) }),
  });

  const removeMutation = useMutation({
    mutationFn: (userId: string) => tenantApi.removeUser(tenant.id, userId),
    onSuccess: () => {
      setRemovingUser(null);
      void queryClient.invalidateQueries({ queryKey: qk.tenantUsers(tenant.id) });
    },
  });

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4" onClick={onClose}>
        <div className="bg-surface-card border border-brand/20 rounded-2xl shadow-xl w-full max-w-3xl p-6 max-h-[85vh] flex flex-col backdrop-blur-card" onClick={(e) => e.stopPropagation()}>
          <div className="flex items-center justify-between mb-4 shrink-0">
            <div>
              <h2 className="text-lg font-semibold text-content-primary">Users — {tenant.name}</h2>
              <p className="text-xs text-content-muted mt-0.5">{users.length} of {tenant.maxUsers} seats used</p>
            </div>
            <div className="flex items-center gap-2">
              <button onClick={() => setShowInvite(true)} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-brand-600 rounded-lg hover:bg-brand-700">
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
                Invite
              </button>
              <button onClick={onClose} className="text-content-muted hover:text-content-primary">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
            </div>
          </div>

          <div className="overflow-auto flex-1">
            {isLoading ? (
              <div className="flex justify-center py-12"><Spinner /></div>
            ) : users.length === 0 ? (
              <div className="text-center py-12 text-sm text-content-muted">No users. Invite the first one.</div>
            ) : (
              <table className="w-full min-w-[640px] text-sm">
                <thead className="border-b border-brand/15 sticky top-0 bg-surface-card">
                  <tr>
                    <th className="text-left px-4 py-3 font-medium text-content-muted">Name</th>
                    <th className="text-left px-4 py-3 font-medium text-content-muted">Email</th>
                    <th className="text-left px-4 py-3 font-medium text-content-muted">Role</th>
                    <th className="text-left px-4 py-3 font-medium text-content-muted">Status</th>
                    <th className="text-left px-4 py-3 font-medium text-content-muted">Last seen</th>
                    <th className="px-4 py-3" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-brand/10">
                  {users.map((user: User) => {
                    const isSelf = user.id === me?.id;
                    const removable = !isSelf && canEditUser((me?.role as UserRole | undefined) ?? null, user.role);
                    return (
                    <tr key={user.id} className="hover:bg-brand/5">
                      <td className="px-4 py-3 font-medium text-content-primary">{user.fullName ?? '—'}</td>
                      <td className="px-4 py-3 text-content-muted text-xs">{user.email}</td>
                      <td className="px-4 py-3">
                        {isSelf ? (
                          <span className="text-xs text-content-secondary">{user.role} <span className="text-content-faint">(you)</span></span>
                        ) : (
                          <select
                            value={user.role}
                            onChange={(e) => {
                              const nextRole = e.target.value;
                              if (nextRole === 'superadmin' && user.role !== 'superadmin') {
                                setPendingSuperadmin(user);
                                return;
                              }
                              roleMutation.mutate({ userId: user.id, role: nextRole });
                            }}
                            className="text-xs border border-brand/20 rounded-sm px-2 py-1 focus:outline-hidden focus:ring-1 focus:ring-brand-600 bg-surface-input text-content-primary"
                          >
                            <option value="user" style={{ background: 'rgb(var(--surface-page))' }}>user</option>
                            <option value="admin" style={{ background: 'rgb(var(--surface-page))' }}>admin</option>
                            <option value="owner" style={{ background: 'rgb(var(--surface-page))' }}>owner</option>
                            <option value="superadmin" style={{ background: 'rgb(var(--surface-page))' }}>superadmin</option>
                          </select>
                        )}
                      </td>
                      <td className="px-4 py-3"><StatusBadge active={user.isActive} /></td>
                      <td className="px-4 py-3 text-content-muted text-xs">{formatDate(user.lastSeenAt)}</td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => setEditingUser(user)}
                            className="text-xs font-medium px-2.5 py-1 rounded-lg border border-brand/20 text-content-muted hover:bg-brand/10"
                          >
                            Edit
                          </button>
                          {isSelf ? (
                            <span className="text-xs font-medium px-2.5 py-1 text-content-faint">You</span>
                          ) : (
                            <button
                              onClick={() => toggleMutation.mutate({ userId: user.id, isActive: !user.isActive })}
                              className="text-xs font-medium px-2.5 py-1 rounded-lg border transition-colors"
                              style={
                                user.isActive
                                  ? { borderColor: 'rgb(var(--bad-rgb) / 0.3)', color: 'rgb(var(--bad-text))' }
                                  : { borderColor: 'rgb(var(--ok-rgb) / 0.3)', color: 'rgb(var(--ok-text))' }
                              }
                            >
                              {user.isActive ? 'Deactivate' : 'Activate'}
                            </button>
                          )}
                          {removable && (
                            <button
                              onClick={() => setRemovingUser(user)}
                              className="text-xs font-medium px-2.5 py-1 rounded-lg border border-danger-border text-danger-on hover:bg-danger-surface transition-colors"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      {showInvite && <InviteModal tenantId={tenant.id} callerRole="superadmin" onClose={() => setShowInvite(false)} />}
      {editingUser && <EditUserModal user={editingUser} tenantId={tenant.id} onClose={() => setEditingUser(null)} />}
      {removingUser && (
        <ConfirmDialog
          title="Remove user from tenant?"
          body={`${removingUser.fullName || removingUser.email} will become unassigned (not deleted) and can be re-assigned later.`}
          confirmLabel="Remove"
          cancelLabel="Cancel"
          isPending={removeMutation.isPending}
          onConfirm={() => removeMutation.mutate(removingUser.id)}
          onCancel={() => setRemovingUser(null)}
        />
      )}
      {pendingSuperadmin && (
        <ConfirmSuperadminModal
          email={pendingSuperadmin.email}
          isPending={roleMutation.isPending}
          onConfirm={() =>
            roleMutation.mutate(
              { userId: pendingSuperadmin.id, role: 'superadmin', confirmSuperadmin: true },
              { onSuccess: () => setPendingSuperadmin(null) },
            )
          }
          onCancel={() => setPendingSuperadmin(null)}
        />
      )}
    </>
  );
}
