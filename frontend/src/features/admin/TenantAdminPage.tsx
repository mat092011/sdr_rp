import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { tenantApi, trainPromptsApi } from '../../api/gateway';
import { useTenant } from '../../contexts/TenantContext';
import type { User, UserRole } from '../../types';
import { assignableRoles, canEditUser } from '../../lib/roles';

type Tab = 'users' | 'organisation' | 'ai-settings' | 'train-prompts';

function InviteModal({
  tenantId,
  callerRole,
  onClose,
}: {
  tenantId: string;
  callerRole: UserRole | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState('user');
  const [error, setError] = useState<string | null>(null);

  const roles = assignableRoles(callerRole);

  const inviteMutation = useMutation({
    mutationFn: () => tenantApi.inviteUser(tenantId, { email, fullName, role }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['tenant-users', tenantId] });
      onClose();
    },
    onError: (err: Error) => setError(err.message),
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-xl max-w-md w-full mx-4 p-6" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-semibold text-gray-900">Invite User</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {error && <div className="mb-4 bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-sm text-red-700">{error}</div>}

        <form onSubmit={(e) => { e.preventDefault(); setError(null); inviteMutation.mutate(); }} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Full name</label>
            <input type="text" required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Jane Smith" className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="jane@company.com" className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Role</label>
            <select value={role} onChange={(e) => setRole(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500">
              {roles.map(r => <option key={r} value={r}>{r.charAt(0).toUpperCase() + r.slice(1)}</option>)}
            </select>
          </div>
          <div className="flex gap-3 pt-2">
            <button type="button" onClick={onClose} className="flex-1 px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50">Cancel</button>
            <button type="submit" disabled={inviteMutation.isPending} className="flex-1 px-4 py-2 text-sm font-medium text-white bg-brand-600 rounded-lg hover:bg-brand-700 disabled:opacity-50">
              {inviteMutation.isPending ? 'Inviting...' : 'Send Invite'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function RoleBadge({ role }: { role: string }) {
  const colors: Record<string, string> = {
    superadmin: 'bg-red-100 text-red-700',
    owner: 'bg-purple-100 text-purple-700',
    admin: 'bg-blue-100 text-blue-700',
    user: 'bg-gray-100 text-gray-600',
  };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${colors[role] ?? 'bg-gray-100 text-gray-600'}`}>
      {role}
    </span>
  );
}

export function TenantAdminPage() {
  const { tenant, role, refresh: refreshTenant } = useTenant();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<Tab>('users');
  const [showInviteModal, setShowInviteModal] = useState(false);

  const [aboutOrgValue, setAboutOrgValue] = useState('');
  const [aboutOrgEditing, setAboutOrgEditing] = useState(false);
  const [aboutOrgError, setAboutOrgError] = useState<string | null>(null);
  const [aboutOrgSaved, setAboutOrgSaved] = useState(false);

  const [openaiKey, setOpenaiKey] = useState('');
  const [geminiKey, setGeminiKey] = useState('');
  const [anthropicKey, setAnthropicKey] = useState('');
  const [showKeys, setShowKeys] = useState<Record<string, boolean>>({});
  const [keysSaved, setKeysSaved] = useState(false);
  const [keysError, setKeysError] = useState<string | null>(null);

  const tenantId = tenant?.id ?? '';

  const { data: users = [], isLoading: usersLoading } = useQuery({
    queryKey: ['tenant-users', tenantId],
    queryFn: () => tenantApi.getUsers(tenantId),
    enabled: !!tenantId,
  });

  const toggleUserMutation = useMutation({
    mutationFn: ({ userId, isActive }: { userId: string; isActive: boolean }) =>
      tenantApi.updateUser(tenantId, userId, { isActive }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['tenant-users', tenantId] }),
  });

  const roleMutation = useMutation({
    mutationFn: ({ userId, newRole }: { userId: string; newRole: string }) =>
      tenantApi.updateUser(tenantId, userId, { role: newRole }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['tenant-users', tenantId] }),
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
      setAboutOrgError(err instanceof Error ? err.message : 'Failed to save.');
    }
  };

  const saveKeysMutation = useMutation({
    mutationFn: () =>
      tenantApi.setAiKeys(tenantId, {
        openaiKey: openaiKey || undefined,
        geminiKey: geminiKey || undefined,
        anthropicKey: anthropicKey || undefined,
      }),
    onSuccess: () => {
      setKeysSaved(true);
      setKeysError(null);
      setTimeout(() => setKeysSaved(false), 3000);
    },
    onError: (err: Error) => setKeysError(err.message),
  });

  const roleOptions = assignableRoles(role);

  const tabs: { id: Tab; label: string }[] = [
    { id: 'users', label: 'Users' },
    { id: 'organisation', label: 'Organisation' },
    { id: 'ai-settings', label: 'AI Settings' },
    { id: 'train-prompts', label: 'Train Prompts' },
  ];

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-white">Workspace Admin</h1>
        <p className="text-sm text-gray-400 mt-1">{tenant?.name}</p>
      </div>

      <div className="border-b border-gray-700 mb-6">
        <nav className="flex gap-6">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id)}
              className={`pb-3 text-sm font-medium border-b-2 transition-colors ${activeTab === t.id ? 'border-brand-600 text-brand-600' : 'border-transparent text-gray-400 hover:text-white'}`}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </div>

      {activeTab === 'users' && (
        <div>
          <div className="flex items-center justify-between mb-4">
            <p className="text-sm text-gray-400">{users.length} of {tenant?.maxUsers ?? '?'} seats used</p>
            <button
              onClick={() => setShowInviteModal(true)}
              className="inline-flex items-center gap-2 px-4 py-2 bg-brand-600 text-white text-sm font-medium rounded-lg hover:bg-brand-700"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
              Invite User
            </button>
          </div>

          {usersLoading ? (
            <div className="flex justify-center py-12"><div className="w-6 h-6 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" /></div>
          ) : users.length === 0 ? (
            <div className="text-center py-12 text-sm text-gray-500">No users yet. Invite your first team member.</div>
          ) : (
            <div className="bg-gray-900 rounded-xl border border-gray-700 overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-gray-800 border-b border-gray-700">
                  <tr>
                    <th className="text-left px-4 py-3 font-medium text-gray-400">Name</th>
                    <th className="text-left px-4 py-3 font-medium text-gray-400">Email</th>
                    <th className="text-left px-4 py-3 font-medium text-gray-400">Role</th>
                    <th className="text-left px-4 py-3 font-medium text-gray-400">Status</th>
                    <th className="text-left px-4 py-3 font-medium text-gray-400">Last seen</th>
                    <th className="px-4 py-3" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-700/50">
                  {users.map((user: User) => {
                    const editable = canEditUser(role, user.role);
                    return (
                      <tr key={user.id} className={`hover:bg-gray-800/40 ${!editable ? 'opacity-60' : ''}`}>
                        <td className="px-4 py-3 font-medium text-white">{user.fullName ?? '—'}</td>
                        <td className="px-4 py-3 text-gray-300 text-xs">{user.email}</td>
                        <td className="px-4 py-3">
                          {editable && roleOptions.length > 0 ? (
                            <select
                              value={user.role}
                              onChange={(e) => roleMutation.mutate({ userId: user.id, newRole: e.target.value })}
                              className="text-xs border border-gray-200 rounded px-2 py-1 focus:outline-none focus:ring-1 focus:ring-brand-500 bg-white"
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
                            {user.isActive ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-gray-400 text-xs">
                          {user.lastSeenAt ? new Date(user.lastSeenAt).toLocaleDateString() : 'Never'}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {editable ? (
                            <button
                              onClick={() => toggleUserMutation.mutate({ userId: user.id, isActive: !user.isActive })}
                              className={`text-xs font-medium px-3 py-1 rounded-lg border transition-colors ${user.isActive ? 'border-red-400 text-red-400 hover:bg-red-900/30' : 'border-green-400 text-green-400 hover:bg-green-900/30'}`}
                            >
                              {user.isActive ? 'Deactivate' : 'Activate'}
                            </button>
                          ) : (
                            <span className="text-xs text-gray-500 italic">protected</span>
                          )}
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
          <p className="text-sm text-gray-400 mb-4">
            Describe your company, product, ideal customer profile, and value proposition. This context will be used by AI features to personalise generated emails and call simulations.
          </p>

          {aboutOrgError && <div className="mb-4 bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-sm text-red-700">{aboutOrgError}</div>}
          {aboutOrgSaved && <div className="mb-4 bg-green-50 border border-green-200 rounded-lg px-3 py-2 text-sm text-green-700">Saved successfully.</div>}

          {aboutOrgEditing ? (
            <div className="space-y-3">
              <textarea
                autoFocus
                rows={8}
                value={aboutOrgValue}
                onChange={e => setAboutOrgValue(e.target.value)}
                placeholder="e.g. We sell a B2B SaaS platform for sales teams. Our ICP is SDR managers at mid-market SaaS companies..."
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 resize-none"
              />
              <div className="flex gap-3">
                <button onClick={saveAboutOrg} className="px-4 py-2 bg-brand-600 text-white text-sm font-medium rounded-lg hover:bg-brand-700">
                  Save
                </button>
                <button onClick={() => { setAboutOrgEditing(false); setAboutOrgError(null); }} className="px-4 py-2 text-gray-600 text-sm font-medium rounded-lg hover:bg-gray-100">
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="bg-gray-800 border border-gray-700 rounded-lg px-4 py-3 min-h-[100px]">
                {tenant?.about
                  ? <p className="text-sm text-gray-100 whitespace-pre-wrap">{tenant.about}</p>
                  : <p className="text-sm text-gray-500 italic">No organisation description yet.</p>
                }
              </div>
              <button
                onClick={() => { setAboutOrgEditing(true); setAboutOrgValue(tenant?.about ?? ''); }}
                className="px-4 py-2 bg-brand-600 text-white text-sm font-medium rounded-lg hover:bg-brand-700"
              >
                {tenant?.about ? 'Edit' : 'Add description'}
              </button>
            </div>
          )}
        </div>
      )}

      {activeTab === 'ai-settings' && (
        <div className="max-w-lg">
          <p className="text-sm text-gray-400 mb-6">Provide your own AI provider keys. If left blank, the platform default keys will be used. Keys are encrypted at rest.</p>

          {keysError && <div className="mb-4 bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-sm text-red-700">{keysError}</div>}
          {keysSaved && <div className="mb-4 bg-green-50 border border-green-200 rounded-lg px-3 py-2 text-sm text-green-700">API keys saved successfully.</div>}

          <div className="space-y-5">
            {[
              { id: 'openai', label: 'OpenAI API Key', value: openaiKey, set: setOpenaiKey, placeholder: 'sk-...' },
              { id: 'gemini', label: 'Google Gemini API Key', value: geminiKey, set: setGeminiKey, placeholder: 'AIza...' },
              { id: 'anthropic', label: 'Anthropic API Key', value: anthropicKey, set: setAnthropicKey, placeholder: 'sk-ant-...' },
            ].map(({ id, label, value, set, placeholder }) => (
              <div key={id}>
                <label className="block text-sm font-medium text-gray-700 mb-1">{label}</label>
                <div className="relative">
                  <input
                    type={showKeys[id] ? 'text' : 'password'}
                    value={value}
                    onChange={(e) => set(e.target.value)}
                    placeholder={placeholder}
                    className="w-full px-3 py-2.5 pr-10 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 font-mono"
                  />
                  <button type="button" onClick={() => setShowKeys(p => ({ ...p, [id]: !p[id] }))} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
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
            {saveKeysMutation.isPending ? 'Saving...' : 'Save API Keys'}
          </button>
        </div>
      )}

      {activeTab === 'train-prompts' && tenantId && (
        <TrainPromptsTab tenantId={tenantId} />
      )}

      {showInviteModal && tenantId && (
        <InviteModal tenantId={tenantId} callerRole={role} onClose={() => setShowInviteModal(false)} />
      )}
    </div>
  );
}

const SYSTEM_PROMPT_META: { key: string; label: string; description: string }[] = [
  { key: 'chat_system', label: 'Prospect System Prompt', description: 'Base wrapper. Variables: {{name}}, {{title}}, {{company}}, {{callType}}, {{language}}, {{difficultyLabel}}, {{difficultyPrompt}}' },
  { key: 'coach_system', label: 'Coach System Prompt', description: 'System prompt for post-call coaching analysis' },
];

const MATRIX_CALL_TYPES: { id: string; label: string }[] = [
  { id: 'cold_call', label: 'Cold Call' },
  { id: 'discovery', label: 'Discovery' },
  { id: 'demo', label: 'Demo' },
  { id: 'closing', label: 'Closing' },
  { id: 'negotiation', label: 'Negotiation' },
];

const MATRIX_DIFFICULTIES: { id: string; label: string; color: string; textColor: string }[] = [
  { id: 'warm', label: 'Warm', color: 'bg-green-900/30 border-green-700/50', textColor: 'text-green-400' },
  { id: 'realistic', label: 'Realistic', color: 'bg-yellow-900/30 border-yellow-700/50', textColor: 'text-yellow-400' },
  { id: 'brutal', label: 'Brutal', color: 'bg-red-900/30 border-red-700/50', textColor: 'text-red-400' },
];

type TrainTab = 'system' | 'matrix';

function PromptEditor({
  promptKey,
  label,
  description,
  overrideMap,
  globalMap,
  tenantId,
  queryClient,
}: {
  promptKey: string;
  label: string;
  description: string;
  overrideMap: Record<string, string>;
  globalMap: Record<string, string>;
  tenantId: string;
  queryClient: ReturnType<typeof useQueryClient>;
}) {
  const [editValue, setEditValue] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const isOverridden = promptKey in overrideMap;
  const isEditing = editValue !== null;
  const globalDefault = globalMap[promptKey] ?? '';

  const saveMutation = useMutation({
    mutationFn: (text: string) => trainPromptsApi.setOverride(tenantId, promptKey, text),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['train-prompt-overrides', tenantId] });
      setEditValue(null);
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    },
  });

  const resetMutation = useMutation({
    mutationFn: () => trainPromptsApi.deleteOverride(tenantId, promptKey),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['train-prompt-overrides', tenantId] }),
  });

  return (
    <div className="bg-gray-900 border border-gray-700 rounded-xl p-4 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div>
          <span className="text-sm font-medium text-white">{label}</span>
          {isOverridden
            ? <span className="ml-2 text-xs px-1.5 py-0.5 rounded-full bg-brand-900 text-brand-400 border border-brand-700">custom</span>
            : <span className="ml-2 text-xs px-1.5 py-0.5 rounded-full bg-gray-800 text-gray-500 border border-gray-700">global default</span>
          }
        </div>
        {isOverridden && !isEditing && (
          <button
            onClick={() => resetMutation.mutate()}
            disabled={resetMutation.isPending}
            className="text-xs text-gray-500 hover:text-theme-danger transition-colors"
          >
            Reset to global
          </button>
        )}
      </div>
      <p className="text-xs text-gray-500">{description}</p>

      {isEditing ? (
        <div className="space-y-3">
          <textarea
            rows={8}
            value={editValue}
            onChange={(e) => setEditValue(e.target.value)}
            className="w-full bg-gray-800 border border-gray-600 rounded-lg px-3 py-2 text-sm text-gray-100 font-mono focus:outline-none focus:ring-2 focus:ring-brand-500 resize-y"
          />
          {globalDefault && (
            <div>
              <p className="text-xs text-gray-600 mb-1">Global default (reference):</p>
              <div className="bg-gray-800/50 border border-gray-700 rounded-lg px-3 py-2 text-xs text-gray-500 font-mono whitespace-pre-wrap max-h-32 overflow-y-auto">
                {globalDefault}
              </div>
            </div>
          )}
          <div className="flex gap-2">
            <button
              onClick={() => saveMutation.mutate(editValue)}
              disabled={saveMutation.isPending}
              className="px-3 py-1.5 bg-brand-600 text-white text-xs font-medium rounded-lg hover:bg-brand-700 disabled:opacity-50"
            >
              {saveMutation.isPending ? 'Saving…' : 'Save'}
            </button>
            <button
              onClick={() => setEditValue(null)}
              className="px-3 py-1.5 text-gray-400 text-xs font-medium rounded-lg hover:bg-gray-800"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <div
            className="bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-xs text-gray-300 font-mono whitespace-pre-wrap max-h-48 overflow-y-auto cursor-pointer hover:border-gray-500 transition-colors"
            onClick={() => setEditValue(overrideMap[promptKey] ?? globalDefault)}
          >
            {isOverridden
              ? overrideMap[promptKey]
              : globalDefault
                ? <span className="text-gray-500">{globalDefault}</span>
                : <span className="italic text-gray-600">No default found — click to add override</span>
            }
          </div>
          {saved && <p className="text-xs text-green-400">Saved.</p>}
          {!isOverridden && (
            <button
              onClick={() => setEditValue(globalDefault)}
              className="text-xs text-brand-400 hover:text-brand-300 transition-colors"
            >
              + Override for this workspace
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function MatrixCellEditor({
  callTypeId,
  difficultyId,
  difficultyLabel,
  difficultyStyle,
  overrideMap,
  globalMap,
  tenantId,
  queryClient,
}: {
  callTypeId: string;
  difficultyId: string;
  difficultyLabel: string;
  difficultyStyle: { color: string; textColor: string };
  overrideMap: Record<string, string>;
  globalMap: Record<string, string>;
  tenantId: string;
  queryClient: ReturnType<typeof useQueryClient>;
}) {
  const [open, setOpen] = useState(false);
  const [editValue, setEditValue] = useState('');
  const [showGlobal, setShowGlobal] = useState(false);
  const promptKey = `chat_matrix_${callTypeId}_${difficultyId}`;
  const isOverridden = promptKey in overrideMap;
  const globalDefault = globalMap[promptKey] ?? '';
  const displayText = isOverridden ? overrideMap[promptKey] : globalDefault;

  const saveMutation = useMutation({
    mutationFn: (text: string) => trainPromptsApi.setOverride(tenantId, promptKey, text),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['train-prompt-overrides', tenantId] });
      setOpen(false);
    },
  });

  const resetMutation = useMutation({
    mutationFn: () => trainPromptsApi.deleteOverride(tenantId, promptKey),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['train-prompt-overrides', tenantId] });
      setOpen(false);
    },
  });

  const handleOpen = () => {
    setEditValue(overrideMap[promptKey] ?? globalDefault);
    setShowGlobal(false);
    setOpen(true);
  };

  return (
    <>
      <button
        onClick={handleOpen}
        className={`w-full text-left px-3 py-2 rounded-lg border text-xs transition-colors hover:opacity-90 ${difficultyStyle.color}`}
      >
        <div className="flex items-center gap-1.5 mb-1">
          <span className={`font-medium ${difficultyStyle.textColor}`}>{difficultyLabel}</span>
          {isOverridden
            ? <span className="text-xs opacity-70 text-white">• custom</span>
            : <span className="text-xs text-gray-600">• default</span>
          }
        </div>
        <p className="text-gray-400 leading-relaxed line-clamp-2">
          {displayText ? displayText.slice(0, 80) + (displayText.length > 80 ? '…' : '') : <span className="italic text-gray-600">empty</span>}
        </p>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setOpen(false)}>
          <div
            className="bg-gray-900 border border-gray-700 rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-700">
              <div>
                <p className="text-sm font-semibold text-white">
                  {MATRIX_CALL_TYPES.find((c) => c.id === callTypeId)?.label} — {difficultyLabel}
                </p>
                <p className="text-xs text-gray-500 mt-0.5">
                  {promptKey} · {isOverridden ? <span className="text-brand-400">custom override</span> : <span className="text-gray-500">global default</span>}
                </p>
              </div>
              <button onClick={() => setOpen(false)} className="text-gray-400 hover:text-white">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-gray-400 mb-1.5">
                  {isOverridden ? 'Workspace override' : 'Editing global default (will become workspace override on save)'}
                </label>
                <textarea
                  rows={12}
                  value={editValue}
                  onChange={(e) => setEditValue(e.target.value)}
                  className="w-full bg-gray-800 border border-gray-600 rounded-lg px-3 py-2 text-sm text-gray-100 font-mono focus:outline-none focus:ring-2 focus:ring-brand-500 resize-y"
                />
              </div>

              {isOverridden && globalDefault && (
                <div>
                  <button
                    onClick={() => setShowGlobal((v) => !v)}
                    className="text-xs text-gray-500 hover:text-gray-300 transition-colors flex items-center gap-1"
                  >
                    <span>{showGlobal ? '▾' : '▸'}</span> Global default (reference)
                  </button>
                  {showGlobal && (
                    <div className="mt-2 bg-gray-800/50 border border-gray-700 rounded-lg px-3 py-2 text-xs text-gray-500 font-mono whitespace-pre-wrap max-h-40 overflow-y-auto">
                      {globalDefault}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-3 px-5 py-4 border-t border-gray-700">
              <div>
                {isOverridden && (
                  <button
                    onClick={() => resetMutation.mutate()}
                    disabled={resetMutation.isPending}
                    className="text-xs text-red-400 hover:text-red-300 transition-colors"
                  >
                    {resetMutation.isPending ? 'Resetting…' : 'Reset to global default'}
                  </button>
                )}
              </div>
              <div className="flex gap-2">
                <button onClick={() => setOpen(false)} className="px-4 py-2 text-sm text-gray-400 rounded-lg hover:bg-gray-800">
                  Cancel
                </button>
                <button
                  onClick={() => saveMutation.mutate(editValue)}
                  disabled={saveMutation.isPending}
                  className="px-4 py-2 bg-brand-600 text-white text-sm font-medium rounded-lg hover:bg-brand-700 disabled:opacity-50"
                >
                  {saveMutation.isPending ? 'Saving…' : 'Save Override'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function TrainPromptsTab({ tenantId }: { tenantId: string }) {
  const queryClient = useQueryClient();
  const [trainTab, setTrainTab] = useState<TrainTab>('matrix');

  const { data: overrides = [], isLoading: overridesLoading } = useQuery({
    queryKey: ['train-prompt-overrides', tenantId],
    queryFn: () => trainPromptsApi.getOverrides(tenantId),
  });

  const { data: globals = [], isLoading: globalsLoading } = useQuery({
    queryKey: ['train-prompt-globals'],
    queryFn: () => trainPromptsApi.getGlobalDefaults(),
  });

  const overrideMap = Object.fromEntries(overrides.map((o) => [o.promptKey, o.promptText]));
  const globalMap = Object.fromEntries(globals.map((g) => [g.promptKey, g.promptText]));

  if (overridesLoading || globalsLoading) {
    return <div className="flex justify-center py-12"><div className="w-6 h-6 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" /></div>;
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-1 p-1 bg-gray-800 rounded-lg w-fit">
        {([['matrix', 'Behavior Matrix'], ['system', 'System Prompts']] as [TrainTab, string][]).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTrainTab(id)}
            className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${trainTab === id ? 'bg-gray-900 text-white' : 'text-gray-400 hover:text-white'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {trainTab === 'matrix' && (
        <div>
          <p className="text-sm text-gray-400 mb-4">
            One prompt per cell (call type × difficulty). Click any cell to view or override for this workspace.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr>
                  <th className="text-left text-xs font-medium text-gray-500 pb-2 pr-3 w-32">Call type</th>
                  {MATRIX_DIFFICULTIES.map((d) => (
                    <th key={d.id} className={`text-xs font-semibold pb-2 px-2 text-center ${d.textColor}`}>
                      {d.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {MATRIX_CALL_TYPES.map((ct) => (
                  <tr key={ct.id}>
                    <td className="text-xs font-medium text-gray-300 pr-3 py-1.5 align-top whitespace-nowrap">{ct.label}</td>
                    {MATRIX_DIFFICULTIES.map((d) => (
                      <td key={d.id} className="px-1.5 py-1.5 align-top min-w-[160px]">
                        <MatrixCellEditor
                          callTypeId={ct.id}
                          difficultyId={d.id}
                          difficultyLabel={d.label}
                          difficultyStyle={{ color: d.color, textColor: d.textColor }}
                          overrideMap={overrideMap}
                          globalMap={globalMap}
                          tenantId={tenantId}
                          queryClient={queryClient}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {trainTab === 'system' && (
        <div className="max-w-2xl space-y-4">
          <p className="text-sm text-gray-400">
            Override the wrapper system prompts. These apply to all call types and difficulties.
          </p>
          {SYSTEM_PROMPT_META.map(({ key, label, description }) => (
            <PromptEditor
              key={key}
              promptKey={key}
              label={label}
              description={description}
              overrideMap={overrideMap}
              globalMap={globalMap}
              tenantId={tenantId}
              queryClient={queryClient}
            />
          ))}
        </div>
      )}
    </div>
  );
}
