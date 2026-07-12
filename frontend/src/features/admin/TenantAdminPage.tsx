import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { tenantApi, userApi } from '../../api/gateway';
import { useTenant } from '../../contexts/TenantContext';
import type { User } from '../../types';
import { qk } from '../../api/queryKeys';
import { ADMIN_LIVE_QUERY, STATIC_QUERY } from '../../api/queryDefaults';
import { assignableRoles, canEditUser, hasRole, ROLES } from '../../lib/roles';
import { Spinner, ConfirmDialog } from '../../components/ui';
import { formatDate } from '../../lib/format';
import { InviteModal } from './components/InviteModal';
import { RoleBadge } from './components/RoleBadge';
import { TrainPromptsTab } from './components/TrainPromptsTab';

type Tab = 'users' | 'organisation' | 'ai-settings' | 'train-prompts';

export function TenantAdminPage() {
  const { t } = useTranslation('admin');
  const { tenant, role, refresh: refreshTenant } = useTenant();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<Tab>('users');
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [removingUser, setRemovingUser] = useState<User | null>(null);

  const [aboutOrgValue, setAboutOrgValue] = useState('');
  const [aboutOrgEditing, setAboutOrgEditing] = useState(false);
  const [aboutOrgError, setAboutOrgError] = useState<string | null>(null);
  const [aboutOrgSaved, setAboutOrgSaved] = useState(false);

  const [chatBaseUrl, setChatBaseUrl] = useState('');
  const [chatApiKey, setChatApiKey] = useState('');
  const [openaiApiKey, setOpenaiApiKey] = useState('');
  const [apolloKey, setApolloKey] = useState('');
  const [showKeys, setShowKeys] = useState<Record<string, boolean>>({});
  const [keysSaved, setKeysSaved] = useState(false);
  const [keysError, setKeysError] = useState<string | null>(null);
  const [usersError, setUsersError] = useState<string | null>(null);

  const tenantId = tenant?.id ?? '';

  const { data: me } = useQuery({
    queryKey: qk.me,
    queryFn: () => userApi.getMe(),
    ...STATIC_QUERY,
  });
  const currentUserId = me?.id ?? null;

  const { data: users = [], isLoading: usersLoading } = useQuery({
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
    try {
      await tenantApi.updateMe({ about: aboutOrgValue.trim() || null });
      await refreshTenant();
      setAboutOrgEditing(false);
      setAboutOrgSaved(true);
      setTimeout(() => setAboutOrgSaved(false), 3000);
    } catch (err: unknown) {
      setAboutOrgError(err instanceof Error ? err.message : t('tenantAdmin.organisation.saved') === '' ? 'Failed to save.' : 'Failed to save.');
    }
  };

  const saveKeysMutation = useMutation({
    mutationFn: () =>
      tenantApi.setAiKeys(tenantId, {
        providers: [
          { provider: 'openai-compatible', baseUrl: chatBaseUrl || undefined, apiKey: chatApiKey || undefined },
          { provider: 'openai', apiKey: openaiApiKey || undefined },
        ],
        apolloKey: apolloKey || undefined,
      }),
    onSuccess: () => {
      setKeysSaved(true);
      setKeysError(null);
      setTimeout(() => setKeysSaved(false), 3000);
    },
    onError: (err: Error) => setKeysError(err.message),
  });

  const roleOptions = assignableRoles(role);

  if (role && !hasRole(role, ROLES.ADMIN)) {
    return <Navigate to="/dashboard" replace />;
  }

  // Train Prompts is hidden by default. A super-admin can open it per-tenant via
  // the Super Admin panel (settings.features.trainPrompts); super-admins always
  // retain access regardless of the flag.
  const canTrainPrompts = hasRole(role, ROLES.OWNER)
    && (role === ROLES.SUPERADMIN || tenant?.settings.features?.trainPrompts === true);

  const tabs: { id: Tab; label: string }[] = [
    { id: 'users', label: t('tenantAdmin.tabs.users') },
    { id: 'organisation', label: t('tenantAdmin.tabs.organisation') },
    ...(hasRole(role, ROLES.OWNER) ? [
      { id: 'ai-settings' as Tab, label: t('tenantAdmin.tabs.aiSettings') },
    ] : []),
    ...(canTrainPrompts ? [
      { id: 'train-prompts' as Tab, label: t('tenantAdmin.tabs.trainPrompts') },
    ] : []),
  ];

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-content-primary">{t('tenantAdmin.title')}</h1>
        <p className="text-sm text-content-muted mt-1">{tenant?.name}</p>
      </div>

      <div className="border-b border-brand/15 mb-6 -mx-4 px-4 overflow-x-auto">
        <nav className="flex gap-6 min-w-max">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id)}
              className={`pb-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${activeTab === t.id ? 'border-brand-600 text-brand-600' : 'border-transparent text-content-muted hover:text-content-primary'}`}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </div>

      {activeTab === 'users' && (
        <div>
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <p className="text-sm text-content-muted">{t('tenantAdmin.users.seats', { used: users.length, max: tenant?.maxUsers ?? '?' })}</p>
            <button
              onClick={() => setShowInviteModal(true)}
              className="inline-flex items-center gap-2 px-4 py-2 bg-brand-600 text-white text-sm font-medium rounded-lg hover:bg-brand-700 whitespace-nowrap"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
              {t('tenantAdmin.users.invite')}
            </button>
          </div>

          {usersError && <div className="mb-4 bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-sm text-red-700">{usersError}</div>}

          {usersLoading ? (
            <div className="flex justify-center py-12"><Spinner /></div>
          ) : users.length === 0 ? (
            <div className="text-center py-12 text-sm text-content-faint">{t('tenantAdmin.users.empty')}</div>
          ) : (
            <div className="bg-surface-card border border-brand/15 rounded-xl overflow-x-auto">
              <table className="w-full min-w-[700px] text-sm">
                <thead className="bg-surface-input/60 border-b border-brand/15">
                  <tr>
                    <th className="text-left px-4 py-3 font-medium text-content-muted">{t('tenantAdmin.users.columns.name')}</th>
                    <th className="text-left px-4 py-3 font-medium text-content-muted">{t('tenantAdmin.users.columns.email')}</th>
                    <th className="text-left px-4 py-3 font-medium text-content-muted">{t('tenantAdmin.users.columns.role')}</th>
                    <th className="text-left px-4 py-3 font-medium text-content-muted">{t('tenantAdmin.users.columns.status')}</th>
                    <th className="text-left px-4 py-3 font-medium text-content-muted">{t('tenantAdmin.users.columns.lastSeen')}</th>
                    <th className="px-4 py-3" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-brand/10">
                  {users.map((user: User) => {
                    const isSelf = user.id === currentUserId;
                    const isOwner = user.role === ROLES.OWNER;
                    const roleEditable = canEditUser(role, user.role) && !isSelf && !isOwner;
                    const statusEditable = canEditUser(role, user.role) && !isSelf && !isOwner;
                    // Owners (and super-admins) can remove strictly-lower users from the tenant.
                    const removable = hasRole(role, ROLES.OWNER) && canEditUser(role, user.role) && !isSelf;
                    return (
                      <tr key={user.id} className={`hover:bg-brand/5 ${!roleEditable && !statusEditable && !removable ? 'opacity-60' : ''}`}>
                        <td className="px-4 py-3 font-medium text-content-primary">{user.fullName ?? '—'}</td>
                        <td className="px-4 py-3 text-content-secondary text-xs">{user.email}</td>
                        <td className="px-4 py-3">
                          {roleEditable && roleOptions.length > 0 ? (
                            <select
                              value={user.role}
                              onChange={(e) => roleMutation.mutate({ userId: user.id, newRole: e.target.value })}
                              className="text-xs border border-brand/20 text-content-primary bg-surface-input rounded px-2 py-1 focus:outline-none focus:ring-1 focus:ring-brand-500"
                            >
                              {roleOptions.map(r => (
                                <option key={r} value={r}>{r}</option>
                              ))}
                            </select>
                          ) : (
                            <RoleBadge role={user.role} />
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${user.isActive ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-600'}`}>
                            {user.isActive ? t('tenantAdmin.users.active') : t('tenantAdmin.users.inactive')}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-content-muted text-xs">
                          {user.lastSeenAt ? formatDate(user.lastSeenAt) : t('tenantAdmin.users.never')}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-1">
                            {statusEditable ? (
                              <button
                                onClick={() => toggleUserMutation.mutate({ userId: user.id, isActive: !user.isActive })}
                                className={`text-xs font-medium px-3 py-1 rounded-lg border transition-colors ${user.isActive ? 'border-red-400 text-red-400 hover:bg-red-900/30' : 'border-green-400 text-green-400 hover:bg-green-900/30'}`}
                              >
                                {user.isActive ? t('tenantAdmin.users.deactivate') : t('tenantAdmin.users.activate')}
                              </button>
                            ) : !removable ? (
                              <span className="text-xs text-content-faint italic">{t('tenantAdmin.users.protected')}</span>
                            ) : null}
                            {removable && (
                              <button
                                onClick={() => setRemovingUser(user)}
                                className="text-xs font-medium px-3 py-1 rounded-lg border border-red-400 text-red-400 hover:bg-red-900/30 transition-colors"
                              >
                                {t('tenantAdmin.users.remove')}
                              </button>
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
        </div>
      )}

      {activeTab === 'organisation' && (
        <div className="max-w-lg">
          <p className="text-sm text-content-muted mb-4">
            {t('tenantAdmin.organisation.intro')}
          </p>

          {aboutOrgError && <div className="mb-4 bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-sm text-red-700">{aboutOrgError}</div>}
          {aboutOrgSaved && <div className="mb-4 bg-green-50 border border-green-200 rounded-lg px-3 py-2 text-sm text-green-700">{t('tenantAdmin.organisation.saved')}</div>}

          {aboutOrgEditing ? (
            <div className="space-y-3">
              <textarea
                autoFocus
                rows={8}
                value={aboutOrgValue}
                onChange={e => setAboutOrgValue(e.target.value)}
                placeholder={t('tenantAdmin.organisation.placeholder')}
                className="w-full bg-surface-input/60 border border-brand/20 text-content-primary placeholder-content-faint rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 resize-none"
              />
              <div className="flex gap-3">
                <button onClick={saveAboutOrg} className="px-4 py-2 bg-brand-600 text-white text-sm font-medium rounded-lg hover:bg-brand-700">
                  {t('tenantAdmin.organisation.save')}
                </button>
                <button onClick={() => { setAboutOrgEditing(false); setAboutOrgError(null); }} className="px-4 py-2 text-content-muted text-sm font-medium rounded-lg hover:bg-brand/10">
                  {t('tenantAdmin.organisation.cancel')}
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="bg-surface-input/60 border border-brand/15 rounded-lg px-4 py-3 min-h-[100px]">
                {tenant?.about
                  ? <p className="text-sm text-content-primary whitespace-pre-wrap">{tenant.about}</p>
                  : <p className="text-sm text-content-faint italic">{t('tenantAdmin.organisation.empty')}</p>
                }
              </div>
              <button
                onClick={() => { setAboutOrgEditing(true); setAboutOrgValue(tenant?.about ?? ''); }}
                className="px-4 py-2 bg-brand-600 text-white text-sm font-medium rounded-lg hover:bg-brand-700"
              >
                {tenant?.about ? t('tenantAdmin.organisation.edit') : t('tenantAdmin.organisation.add')}
              </button>
            </div>
          )}
        </div>
      )}

      {activeTab === 'ai-settings' && (
        <div className="max-w-lg">
          <p className="text-sm text-content-muted mb-6">{t('tenantAdmin.aiSettings.intro')}</p>

          {keysError && <div className="mb-4 bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-sm text-red-700">{keysError}</div>}
          {keysSaved && <div className="mb-4 bg-green-50 border border-green-200 rounded-lg px-3 py-2 text-sm text-green-700">{t('tenantAdmin.aiSettings.saved')}</div>}

          <div className="space-y-5">
            <div>
              <label className="block text-sm font-medium text-content-secondary mb-1">{t('tenantAdmin.aiSettings.chatEndpoint')}</label>
              <input
                type="url"
                value={chatBaseUrl}
                onChange={(e) => setChatBaseUrl(e.target.value)}
                placeholder="https://api.openai.com/v1"
                className="w-full px-3 py-2.5 bg-surface-input/60 border border-brand/20 text-content-primary placeholder-content-faint rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 font-mono"
              />
            </div>
            {[
              { id: 'chat', label: t('tenantAdmin.aiSettings.chatKey'), value: chatApiKey, set: setChatApiKey, placeholder: 'API key' },
              { id: 'openai', label: t('tenantAdmin.aiSettings.openai'), value: openaiApiKey, set: setOpenaiApiKey, placeholder: 'sk-...' },
              { id: 'apollo', label: t('tenantAdmin.aiSettings.apollo'), value: apolloKey, set: setApolloKey, placeholder: 'Apollo API key' },
            ].map(({ id, label, value, set, placeholder }) => (
              <div key={id}>
                <label className="block text-sm font-medium text-content-secondary mb-1">{label}</label>
                <div className="relative">
                  <input
                    type={showKeys[id] ? 'text' : 'password'}
                    value={value}
                    onChange={(e) => set(e.target.value)}
                    placeholder={placeholder}
                    className="w-full px-3 py-2.5 pr-10 bg-surface-input/60 border border-brand/20 text-content-primary placeholder-content-faint rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 font-mono"
                  />
                  <button type="button" onClick={() => setShowKeys(p => ({ ...p, [id]: !p[id] }))} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-content-muted hover:text-content-secondary">
                    {showKeys[id] ? (
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" /></svg>
                    ) : (
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>
                    )}
                  </button>
                </div>
              </div>
            ))}
          </div>

          <button onClick={() => saveKeysMutation.mutate()} disabled={saveKeysMutation.isPending} className="mt-6 px-6 py-2.5 bg-brand-600 text-white text-sm font-medium rounded-lg hover:bg-brand-700 disabled:opacity-50">
            {saveKeysMutation.isPending ? t('tenantAdmin.aiSettings.saving') : t('tenantAdmin.aiSettings.save')}
          </button>
        </div>
      )}

      {activeTab === 'train-prompts' && tenantId && (
        <TrainPromptsTab tenantId={tenantId} />
      )}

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
