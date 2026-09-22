import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { tenantApi, userApi } from '../../../api/gateway';
import type { Tenant, User } from '../../../types';
import { qk } from '../../../api/queryKeys';
import { ADMIN_LIVE_QUERY, STATIC_QUERY } from '../../../api/queryDefaults';
import { Badge, Button, Select, Spinner, TextInput } from '../../../components/ui';
import { formatDate } from '../../../lib/format';
import { PlanBadge, StatusBadge } from './shared';
import { AssignUserModal } from './AssignUserModal';
import { EditUserModal } from './EditUserModal';
import { InviteUserGlobalModal } from './InviteUserGlobalModal';
import { ConfirmSuperadminModal } from './ConfirmSuperadminModal';

export type UserWithTenant = User & {
  tenantId: string | null;
  tenantName: string | null;
  tenantSlug: string | null;
  tenantPlan: string | null;
  isOrphaned?: boolean;
  isUnassigned?: boolean;
};

export function UsersTab() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [tenantFilter, setTenantFilter] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [assigningUser, setAssigningUser] = useState<UserWithTenant | null>(null);
  const [editingUser, setEditingUser] = useState<UserWithTenant | null>(null);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [pendingSuperadmin, setPendingSuperadmin] = useState<UserWithTenant | null>(null);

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

  // Current user — used to prevent self role change / self deactivation in the UI.
  const { data: me } = useQuery({
    queryKey: qk.me,
    queryFn: () => userApi.getMe(),
    ...STATIC_QUERY,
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
    mutationFn: ({ tenantId, userId, role, confirmSuperadmin }: { tenantId: string; userId: string; role: string; confirmSuperadmin?: boolean }) =>
      tenantApi.updateUser(tenantId, userId, { role, confirmSuperadmin }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: qk.adminUsers }),
  });

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3 mb-5">
        {/* The three filters were hand-rolled copies of `inputClass` that had drifted from it, and
            what they had dropped is the part that matters on a phone: `pointer-coarse:min-h-11`
            (the 44px touch floor) and `pointer-coarse:text-base`, without which iOS zooms the page
            on focus. The in-row role select keeps its own compact sizing — it lives in a table that
            already scrolls horizontally, and growing it would widen every row. */}
        <div className="relative flex-1 min-w-[180px] max-w-xs">
          <svg aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 z-10 w-4 h-4 text-content-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
          <TextInput
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search users by name or email"
            placeholder="Search by name or email..."
            className="pl-9"
          />
        </div>
        <Select aria-label="Filter by tenant" value={tenantFilter} onChange={(e) => setTenantFilter(e.target.value)} className="w-auto">
          <option value="">All tenants</option>
          {tenants.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </Select>
        <Select aria-label="Filter by role" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} className="w-auto">
          <option value="">All roles</option>
          <option value="superadmin">Super Admin</option>
          <option value="owner">Owner</option>
          <option value="admin">Admin</option>
          <option value="user">User</option>
        </Select>
        <span className="text-sm text-content-muted whitespace-nowrap">{filtered.length} user{filtered.length !== 1 ? 's' : ''}</span>
        <Button
          className="ml-auto whitespace-nowrap"
          onClick={() => setShowInviteModal(true)}
          disabled={tenants.length === 0}
        >
          <svg className="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          Invite User
        </Button>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16"><Spinner /></div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16 text-sm text-content-faint">No users match your filters.</div>
      ) : (
        <div className="bg-surface-card rounded-xl border border-brand/15 overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="bg-surface-input/60 border-b border-brand/15">
              {/* Same omission as the tenant table: with no `scope`, a cell has no heading to be
                  announced under, and the actions column had no heading text to announce. */}
              <tr>
                {['Name', 'Email', 'Tenant', 'Role', 'Status', 'Last seen'].map((heading) => (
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
              {filtered.map((user: UserWithTenant) => {
                const isSelf = user.id === me?.id;
                // Orphaned (auth-only) and unassigned (tenant deleted) users both lack a tenant.
                const noTenant = !user.tenantId;
                return (
                <tr key={user.id} className={`hover:bg-brand/5 ${user.isOrphaned ? 'opacity-60' : ''}`}>
                  <td className="px-4 py-3 font-medium text-content-primary">{user.fullName ?? '—'}</td>
                  <td className="px-4 py-3 text-content-secondary text-xs">{user.email}</td>
                  <td className="px-4 py-3">
                    {noTenant ? (
                      <Badge className="border border-warning-border bg-warning-surface text-warning-on">
                        {user.isUnassigned ? 'Unassigned' : 'No tenant'}
                      </Badge>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <span className="text-content-secondary text-xs">{user.tenantName ?? '—'}</span>
                        {user.tenantPlan && <PlanBadge plan={user.tenantPlan} />}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {noTenant ? (
                      <span className="text-xs text-content-muted">—</span>
                    ) : isSelf ? (
                      <span className="text-xs text-content-secondary">{user.role} <span className="text-content-faint">(you)</span></span>
                    ) : (
                      <select
                        value={user.role}
                        onChange={(e) => {
                          if (!user.tenantId) return;
                          const nextRole = e.target.value;
                          if (nextRole === 'superadmin' && user.role !== 'superadmin') {
                            setPendingSuperadmin(user);
                            return;
                          }
                          roleMutation.mutate({ tenantId: user.tenantId, userId: user.id, role: nextRole });
                        }}
                        aria-label={`Role for ${user.email}`}
                        className="text-xs border border-brand/20 rounded-sm px-2 py-1 focus:outline-hidden focus:ring-1 focus:ring-brand-600 bg-surface-input text-content-primary"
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
                      ? <Badge className="bg-warning-surface text-warning-on">Auth only</Badge>
                      : <StatusBadge active={user.isActive} />
                    }
                  </td>
                  <td className="px-4 py-3 text-content-muted text-xs">
                    {formatDate(user.lastSeenAt)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {/* Named by email rather than by display name: `fullName` is nullable and shows
                        as an em dash in the first column, and it is the address that identifies the
                        account anyway. Seventeen rows of "Edit" / "Deactivate" otherwise leave the
                        row your eye is on as the only thing saying whose access you are revoking —
                        and revoking it takes one click with no confirmation step. */}
                    <div className="flex items-center justify-end gap-1">
                      {noTenant ? (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => setAssigningUser(user)}
                          aria-label={`Assign ${user.email} to a tenant`}
                        >
                          Assign
                        </Button>
                      ) : (
                        <>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => setEditingUser(user)}
                            aria-label={`Edit ${user.email}`}
                          >
                            Edit
                          </Button>
                          {isSelf ? (
                            <span className="text-xs font-medium px-2.5 py-1 text-content-faint">You</span>
                          ) : (
                            // Deactivating revokes access on one click, with no
                            // confirmation step — so it is marked. Activating is not
                            // a warning and goes neutral.
                            <Button
                              variant={user.isActive ? 'danger' : 'secondary'}
                              size="sm"
                              onClick={() => toggleMutation.mutate({ tenantId: user.tenantId!, userId: user.id, isActive: !user.isActive })}
                              aria-label={`${user.isActive ? 'Deactivate' : 'Activate'} ${user.email}`}
                            >
                              {user.isActive ? 'Deactivate' : 'Activate'}
                            </Button>
                          )}
                        </>
                      )}
                    </div>
                  </td>
                </tr>
                );
              })}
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

      {pendingSuperadmin && pendingSuperadmin.tenantId && (
        <ConfirmSuperadminModal
          email={pendingSuperadmin.email}
          isPending={roleMutation.isPending}
          onConfirm={() =>
            roleMutation.mutate(
              { tenantId: pendingSuperadmin.tenantId!, userId: pendingSuperadmin.id, role: 'superadmin', confirmSuperadmin: true },
              { onSuccess: () => setPendingSuperadmin(null) },
            )
          }
          onCancel={() => setPendingSuperadmin(null)}
        />
      )}
    </div>
  );
}
