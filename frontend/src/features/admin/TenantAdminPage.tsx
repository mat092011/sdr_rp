import { useId, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { tenantApi, userApi } from '../../api/gateway';
import { useTenant } from '../../contexts/TenantContext';
import type { User, UserRole } from '../../types';
import { qk } from '../../api/queryKeys';
import { ADMIN_LIVE_QUERY, STATIC_QUERY } from '../../api/queryDefaults';
import { assignableRoles, canEditUser, hasRole, ROLES } from '../../lib/roles';
import { Button, ConfirmDialog, InlineError, PageHeader, Spinner } from '../../components/ui';
import { Tabs } from '../../components/ui/base';
import { formatDate } from '../../lib/format';
import { inputClass } from '../../lib/styles';
import { InviteModal } from './components/InviteModal';
import { RoleBadge } from './components/RoleBadge';

type Tab = 'users' | 'organisation';

export function TenantAdminPage() {
  const { t, i18n } = useTranslation(['admin', 'common']);
  const { tenant, role, refresh: refreshTenant } = useTenant();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<Tab>('users');
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [removingUser, setRemovingUser] = useState<User | null>(null);
  const aboutOrgId = useId();

  const [aboutOrgValue, setAboutOrgValue] = useState('');
  const [aboutOrgEditing, setAboutOrgEditing] = useState(false);
  const [aboutOrgError, setAboutOrgError] = useState<string | null>(null);
  const [aboutOrgSaved, setAboutOrgSaved] = useState(false);
  const [aboutOrgSaving, setAboutOrgSaving] = useState(false);

  const [usersError, setUsersError] = useState<string | null>(null);

  const tenantId = tenant?.id ?? '';

  const { data: me } = useQuery({
    queryKey: qk.me,
    queryFn: () => userApi.getMe(),
    ...STATIC_QUERY,
  });
  const currentUserId = me?.id ?? null;

  const {
    data: users = [],
    isLoading: usersLoading,
    isError: usersLoadFailed,
    refetch: refetchUsers,
  } = useQuery({
    queryKey: qk.tenantUsers(tenantId),
    queryFn: () => tenantApi.getUsers(tenantId),
    enabled: !!tenantId,
    ...ADMIN_LIVE_QUERY,
  });

  const toggleUserMutation = useMutation({
    mutationFn: ({ userId, isActive }: { userId: string; isActive: boolean }) =>
      tenantApi.updateUser(tenantId, userId, { isActive }),
    onSuccess: () => {
      setUsersError(null);
      void queryClient.invalidateQueries({ queryKey: qk.tenantUsers(tenantId) });
    },
    onError: (err: Error) => setUsersError(err.message),
  });

  const roleMutation = useMutation({
    mutationFn: ({ userId, newRole }: { userId: string; newRole: string }) =>
      tenantApi.updateUser(tenantId, userId, { role: newRole }),
    onSuccess: () => {
      setUsersError(null);
      void queryClient.invalidateQueries({ queryKey: qk.tenantUsers(tenantId) });
    },
    onError: (err: Error) => setUsersError(err.message),
  });

  const removeMutation = useMutation({
    mutationFn: (userId: string) => tenantApi.removeUser(tenantId, userId),
    onSuccess: () => {
      setUsersError(null);
      setRemovingUser(null);
      void queryClient.invalidateQueries({ queryKey: qk.tenantUsers(tenantId) });
    },
    onError: (err: Error) => setUsersError(err.message),
  });

  const saveAboutOrg = async () => {
    setAboutOrgError(null);
    setAboutOrgSaved(false);
    setAboutOrgSaving(true);
    try {
      await tenantApi.updateMe({ about: aboutOrgValue.trim() || null });
      await refreshTenant();
      setAboutOrgEditing(false);
      setAboutOrgSaved(true);
      setTimeout(() => setAboutOrgSaved(false), 3000);
    } catch (err: unknown) {
      // The fallback was a hard-coded English "Failed to save." behind a ternary whose two branches
      // returned the same string.
      setAboutOrgError(err instanceof Error && err.message ? err.message : t('tenantAdmin.organisation.saveFailed'));
    } finally {
      setAboutOrgSaving(false);
    }
  };

  const roleOptions = assignableRoles(role);

  if (role && !hasRole(role, ROLES.ADMIN)) {
    return <Navigate to="/dashboard" replace />;
  }

  const maxUsers = tenant?.maxUsers;
  const seatsFull = typeof maxUsers === 'number' && users.length >= maxUsers;

  /**
   * What the current admin may do to one member. Computed once per row and read by both layouts, so
   * the table and the phone list cannot disagree about who is editable.
   */
  const permissionsFor = (user: User) => {
    const isSelf = user.id === currentUserId;
    const isOwner = user.role === ROLES.OWNER;
    const editable = canEditUser(role, user.role) && !isSelf && !isOwner;
    // Owners (and super-admins) can remove strictly-lower users from the tenant.
    const removable = hasRole(role, ROLES.OWNER) && canEditUser(role, user.role) && !isSelf;
    return { isSelf, roleEditable: editable && roleOptions.length > 0, statusEditable: editable, removable };
  };

  const displayName = (user: User) => user.fullName || user.email;

  // Render helpers, not components: a component declared inside this function is a new type on every
  // render, so React would remount the role <select> on each update and throw keyboard focus away.
  const statusBadge = (active: boolean) => (
    <span
      className={`inline-flex items-center gap-1.5 rounded-pill border px-2 py-0.5 text-caption font-medium ${
        active ? 'border-success-border bg-success-surface text-success-on' : 'border-brand-border text-content-muted'
      }`}
    >
      <span aria-hidden="true" className={`size-1.5 rounded-pill ${active ? 'bg-success' : 'bg-content-muted'}`} />
      {active ? t('tenantAdmin.users.active') : t('tenantAdmin.users.inactive')}
    </span>
  );

  const roleControl = (user: User, editable: boolean) =>
    editable ? (
      <select
        value={user.role}
        aria-label={`${t('tenantAdmin.users.columns.role')}: ${displayName(user)}`}
        onChange={(e) => roleMutation.mutate({ userId: user.id, newRole: e.target.value })}
        disabled={roleMutation.isPending}
        className="h-8 rounded-control border border-brand/30 bg-surface-input/70 pl-2 pr-7 text-caption text-content-primary transition-colors hover:border-brand/50 focus:outline-hidden focus:ring-2 focus:ring-brand-600/70 disabled:opacity-60 pointer-coarse:h-11"
      >
        {roleOptions.map((r) => (
          <option key={r} value={r}>
            {t(`common:roles.${r}`, { defaultValue: r })}
          </option>
        ))}
      </select>
    ) : (
      <RoleBadge role={user.role as UserRole} />
    );

  const rowActions = (user: User) => {
    const { isSelf, statusEditable, removable } = permissionsFor(user);
    if (!statusEditable && !removable) {
      // Was an italic "protected" in the faint grey, beside a row dimmed to 60% — which made the
      // owner, and the admin looking at their own row, read as disabled accounts.
      return isSelf ? <span className="text-caption text-content-muted">{t('tenantAdmin.users.you')}</span> : null;
    }
    return (
      <div className="flex items-center justify-end gap-1.5" role="group" aria-label={t('tenantAdmin.users.actionsFor', { name: displayName(user) })}>
        {statusEditable && (
          // Deactivating is reversible, so it is a quiet control; only Remove, which is not, is red.
          <Button
            variant="secondary"
            size="sm"
            disabled={toggleUserMutation.isPending}
            onClick={() => toggleUserMutation.mutate({ userId: user.id, isActive: !user.isActive })}
          >
            {user.isActive ? t('tenantAdmin.users.deactivate') : t('tenantAdmin.users.activate')}
          </Button>
        )}
        {removable && (
          <Button variant="danger" size="sm" onClick={() => setRemovingUser(user)}>
            {t('tenantAdmin.users.remove')}
          </Button>
        )}
      </div>
    );
  };

  const lastSeen = (user: User) =>
    user.lastSeenAt
      ? formatDate(user.lastSeenAt, i18n.language, { day: 'numeric', month: 'short', year: 'numeric' })
      : t('tenantAdmin.users.never');

  return (
    <div className="mx-auto w-[min(64rem,92%)] py-8">
      <PageHeader className="mb-6" title={t('tenantAdmin.title')} description={tenant?.name} />

      {/* Real tabs. The strip was two buttons in a <nav> with no tablist, no selected state for
          assistive tech and no arrow keys, and its active tab was `text-brand-600` — the brand fill
          as text, 2.0:1 on the dark page. Campaigns already skinned this primitive in Phase 5. */}
      <Tabs.Root value={activeTab} onValueChange={(next) => setActiveTab(next as Tab)}>
        <Tabs.List className="mb-6">
          <Tabs.Tab value="users">{t('tenantAdmin.tabs.users')}</Tabs.Tab>
          <Tabs.Tab value="organisation">{t('tenantAdmin.tabs.organisation')}</Tabs.Tab>
          <Tabs.Indicator />
        </Tabs.List>

        <Tabs.Panel value="users">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-label text-content-secondary tabular-nums">
                {t('tenantAdmin.users.seats', { used: users.length, max: maxUsers ?? '?' })}
              </p>
              {seatsFull && <p className="mt-0.5 text-caption text-warning-on">{t('tenantAdmin.users.seatLimit')}</p>}
            </div>
            <Button onClick={() => setShowInviteModal(true)} disabled={seatsFull}>
              <svg className="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
              {t('tenantAdmin.users.invite')}
            </Button>
          </div>

          {usersError && <InlineError className="mb-4" message={usersError} />}

          {usersLoading ? (
            <div role="status" className="flex justify-center py-12">
              <Spinner />
            </div>
          ) : usersLoadFailed ? (
            <InlineError message={t('tenantAdmin.users.loadFailed')} onRetry={() => void refetchUsers()} />
          ) : users.length === 0 ? (
            <p className="rounded-panel border border-dashed border-brand-border py-12 text-center text-label text-content-muted">
              {t('tenantAdmin.users.empty')}
            </p>
          ) : (
            <>
              {/* Desktop and tablet: a table. It used to be the only layout, at a 700px minimum inside
                  a scroll box, so on a phone the role, status and every action sat off-screen with
                  nothing saying the table scrolled. */}
              <div className="hidden overflow-hidden rounded-panel border border-brand-border bg-surface-card/60 md:block">
                <table className="w-full text-label">
                  <thead className="border-b border-brand-border bg-surface-page/40">
                    <tr>
                      <th scope="col" className="px-4 py-3 text-left text-caption font-medium text-content-muted">{t('tenantAdmin.users.columns.name')}</th>
                      <th scope="col" className="px-4 py-3 text-left text-caption font-medium text-content-muted">{t('tenantAdmin.users.columns.role')}</th>
                      <th scope="col" className="px-4 py-3 text-left text-caption font-medium text-content-muted">{t('tenantAdmin.users.columns.status')}</th>
                      <th scope="col" className="px-4 py-3 text-left text-caption font-medium text-content-muted">{t('tenantAdmin.users.columns.lastSeen')}</th>
                      <th scope="col" className="px-4 py-3"><span className="sr-only">{t('tenantAdmin.users.columns.actions')}</span></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-brand-border">
                    {users.map((user: User) => {
                      const { roleEditable } = permissionsFor(user);
                      return (
                        <tr key={user.id} className="transition-colors hover:bg-brand-surface/60">
                          {/* Name and email share a cell: an email column of its own wrapped a long
                              address onto two lines and pushed the actions out of the row. */}
                          <td className="px-4 py-3">
                            <div className="max-w-[14rem] lg:max-w-[20rem]">
                              <p className="truncate font-medium text-content-primary">{user.fullName ?? '—'}</p>
                              <p className="truncate text-caption text-content-muted" title={user.email}>{user.email}</p>
                            </div>
                          </td>
                          <td className="px-4 py-3">{roleControl(user, roleEditable)}</td>
                          <td className="px-4 py-3">{statusBadge(user.isActive)}</td>
                          <td className="whitespace-nowrap px-4 py-3 text-caption text-content-muted tabular-nums">{lastSeen(user)}</td>
                          <td className="px-4 py-3 text-right">{rowActions(user)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Phone: one card per member, with every control reachable without sideways scroll. */}
              <ul className="divide-y divide-brand-border overflow-hidden rounded-panel border border-brand-border bg-surface-card/60 md:hidden">
                {users.map((user: User) => {
                  const { roleEditable } = permissionsFor(user);
                  return (
                    <li key={user.id} className="space-y-3 px-4 py-3">
                      <div className="min-w-0">
                        <p className="truncate text-label font-medium text-content-primary">{user.fullName ?? '—'}</p>
                        <p className="truncate text-caption text-content-muted">{user.email}</p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {roleControl(user, roleEditable)}
                        {statusBadge(user.isActive)}
                        <span className="text-caption text-content-muted">
                          {t('tenantAdmin.users.columns.lastSeen')}: {lastSeen(user)}
                        </span>
                      </div>
                      {rowActions(user)}
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </Tabs.Panel>

        <Tabs.Panel value="organisation">
          <div className="max-w-2xl">
            <p className="mb-4 max-w-[65ch] text-label text-content-muted">{t('tenantAdmin.organisation.intro')}</p>

            {aboutOrgError && <InlineError className="mb-4" message={aboutOrgError} />}
            {aboutOrgSaved && (
              <p role="status" className="mb-4 rounded-card border border-success-border bg-success-surface px-3 py-2 text-label text-success-on">
                {t('tenantAdmin.organisation.saved')}
              </p>
            )}

            {aboutOrgEditing ? (
              <div className="space-y-3">
                <label htmlFor={aboutOrgId} className="sr-only">
                  {t('tenantAdmin.tabs.organisation')}
                </label>
                <textarea
                  id={aboutOrgId}
                  autoFocus
                  rows={8}
                  value={aboutOrgValue}
                  onChange={(e) => setAboutOrgValue(e.target.value)}
                  placeholder={t('tenantAdmin.organisation.placeholder')}
                  className={`w-full resize-y ${inputClass}`}
                />
                <div className="flex gap-2">
                  <Button onClick={() => void saveAboutOrg()} disabled={aboutOrgSaving} aria-busy={aboutOrgSaving}>
                    {t('tenantAdmin.organisation.save')}
                  </Button>
                  <Button variant="quiet" onClick={() => { setAboutOrgEditing(false); setAboutOrgError(null); }}>
                    {t('tenantAdmin.organisation.cancel')}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="min-h-[100px] rounded-card border border-brand-border bg-surface-card/60 px-4 py-3">
                  {tenant?.about ? (
                    <p className="whitespace-pre-wrap text-label text-content-primary">{tenant.about}</p>
                  ) : (
                    <p className="text-label text-content-muted">{t('tenantAdmin.organisation.empty')}</p>
                  )}
                </div>
                <Button
                  variant={tenant?.about ? 'secondary' : 'primary'}
                  onClick={() => { setAboutOrgEditing(true); setAboutOrgValue(tenant?.about ?? ''); }}
                >
                  {tenant?.about ? t('tenantAdmin.organisation.edit') : t('tenantAdmin.organisation.add')}
                </Button>
              </div>
            )}
          </div>
        </Tabs.Panel>
      </Tabs.Root>

      {showInviteModal && tenantId && (
        <InviteModal tenantId={tenantId} callerRole={role} onClose={() => setShowInviteModal(false)} />
      )}

      {removingUser && (
        <ConfirmDialog
          title={t('tenantAdmin.users.removeConfirmTitle')}
          body={t('tenantAdmin.users.removeConfirmBody', {
            name: removingUser.fullName || removingUser.email,
            tenant: tenant?.name ?? '',
          })}
          confirmLabel={t('tenantAdmin.users.removeConfirmButton')}
          cancelLabel={t('tenantAdmin.users.removeCancel')}
          isPending={removeMutation.isPending}
          onConfirm={() => removeMutation.mutate(removingUser.id)}
          onCancel={() => setRemovingUser(null)}
        />
      )}
    </div>
  );
}
