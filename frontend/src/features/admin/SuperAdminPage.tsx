import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { tenantApi, usageApi } from '../../api/gateway';
import { useTenant } from '../../contexts/TenantContext';
import type { Tenant, TenantPlan, AiProvider, User } from '../../types';

type SuperAdminTab = 'tenants' | 'users' | 'usage';

const PLAN_COLORS: Record<TenantPlan, string> = {
  demo: 'bg-amber-100 text-amber-700',
  starter: 'bg-blue-100 text-blue-700',
  pro: 'bg-indigo-100 text-indigo-700',
  enterprise: 'bg-purple-100 text-purple-700',
};

function PlanBadge({ plan }: { plan: TenantPlan | string }) {
  const color = PLAN_COLORS[plan as TenantPlan] ?? 'bg-gray-100 text-gray-600';
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${color}`}>
      {plan.charAt(0).toUpperCase() + plan.slice(1)}
    </span>
  );
}


function StatusBadge({ active }: { active: boolean }) {
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${active ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-600'}`}>
      {active ? 'Active' : 'Inactive'}
    </span>
  );
}

// --- New Tenant Modal ---

interface NewTenantForm {
  name: string;
  slug: string;
  plan: TenantPlan;
  ownerEmail: string;
  ownerName: string;
  maxUsers: number;
  aiProvider: AiProvider;
}

function NewTenantModal({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<NewTenantForm>({
    name: '',
    slug: '',
    plan: 'demo',
    ownerEmail: '',
    ownerName: '',
    maxUsers: 5,
    aiProvider: 'openai',
  });
  const [error, setError] = useState<string | null>(null);

  const set = <K extends keyof NewTenantForm>(key: K, value: NewTenantForm[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const autoSlug = (name: string) =>
    name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  const mutation = useMutation({
    mutationFn: () => tenantApi.create({ ...form }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['tenants'] });
      onClose();
    },
    onError: (err: Error) => setError(err.message),
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full mx-4 p-6 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-semibold text-gray-900">New Tenant</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
        </div>

        {error && <div className="mb-4 bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-sm text-red-700">{error}</div>}

        <form onSubmit={(e) => { e.preventDefault(); setError(null); mutation.mutate(); }} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">Company name</label>
              <input type="text" required value={form.name} onChange={(e) => { set('name', e.target.value); if (!form.slug) set('slug', autoSlug(e.target.value)); }} placeholder="Acme Corp" className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500" />
            </div>
            <div className="col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">Slug</label>
              <input type="text" required value={form.slug} onChange={(e) => set('slug', e.target.value)} placeholder="acme-corp" pattern="[a-z0-9\-]+" className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-brand-500" />
              <p className="text-xs text-gray-400 mt-1">Lowercase letters, numbers, and hyphens only.</p>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Plan</label>
              <select value={form.plan} onChange={(e) => set('plan', e.target.value as TenantPlan)} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500">
                <option value="demo">Demo</option>
                <option value="starter">Starter</option>
                <option value="pro">Pro</option>
                <option value="enterprise">Enterprise</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Max users</label>
              <input type="number" min={1} max={500} value={form.maxUsers} onChange={(e) => set('maxUsers', Number(e.target.value))} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500" />
            </div>
            <div className="col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">AI Provider</label>
              <select value={form.aiProvider} onChange={(e) => set('aiProvider', e.target.value as AiProvider)} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500">
                <option value="openai">OpenAI</option>
                <option value="gemini">Google Gemini</option>
                <option value="anthropic">Anthropic</option>
              </select>
            </div>
          </div>

          <div className="border-t border-gray-100 pt-4">
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">Owner Account</p>
            <div className="space-y-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Owner name</label>
                <input type="text" required value={form.ownerName} onChange={(e) => set('ownerName', e.target.value)} placeholder="Jane Smith" className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Owner email</label>
                <input type="email" required value={form.ownerEmail} onChange={(e) => set('ownerEmail', e.target.value)} placeholder="jane@acme.com" className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500" />
              </div>
            </div>
          </div>

          <div className="flex gap-3 pt-2">
            <button type="button" onClick={onClose} className="flex-1 px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50">Cancel</button>
            <button type="submit" disabled={mutation.isPending} className="flex-1 px-4 py-2 text-sm font-medium text-white bg-brand-600 rounded-lg hover:bg-brand-700 disabled:opacity-50">
              {mutation.isPending ? 'Creating...' : 'Create Tenant'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// --- Edit Tenant Modal ---

function EditTenantModal({ tenant, onClose }: { tenant: Tenant; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState(tenant.name);
  const [slug, setSlug] = useState(tenant.slug);
  const [plan, setPlan] = useState<TenantPlan>(tenant.plan);
  const [isActive, setIsActive] = useState(tenant.isActive);
  const [demoExpiresAt, setDemoExpiresAt] = useState(tenant.demoExpiresAt ? tenant.demoExpiresAt.slice(0, 10) : '');
  const [maxUsers, setMaxUsers] = useState(tenant.maxUsers);
  const [aiProvider, setAiProvider] = useState<AiProvider>(tenant.aiProvider);
  const [about, setAbout] = useState(tenant.about ?? '');
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () =>
      tenantApi.update(tenant.id, {
        name,
        slug,
        plan,
        isActive,
        demoExpiresAt: demoExpiresAt ? new Date(demoExpiresAt).toISOString() : null,
        maxUsers,
        aiProvider,
        about: about.trim() || null,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['tenants'] });
      onClose();
    },
    onError: (err: Error) => setError(err.message),
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full mx-4 p-6 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">Edit Tenant</h2>
            <p className="text-sm text-gray-500 font-mono">{tenant.id.slice(0, 8)}…</p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
        </div>

        {error && <div className="mb-4 bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-sm text-red-700">{error}</div>}

        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">Company name</label>
              <input type="text" value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500" />
            </div>
            <div className="col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">Slug</label>
              <input type="text" value={slug} onChange={(e) => setSlug(e.target.value)} pattern="[a-z0-9\-]+" className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-brand-500" />
              <p className="text-xs text-amber-600 mt-1">Warning: changing slug may break existing bookmarks or integrations.</p>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Plan</label>
              <select value={plan} onChange={(e) => setPlan(e.target.value as TenantPlan)} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500">
                <option value="demo">Demo</option>
                <option value="starter">Starter</option>
                <option value="pro">Pro</option>
                <option value="enterprise">Enterprise</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Max users</label>
              <input type="number" min={1} max={500} value={maxUsers} onChange={(e) => setMaxUsers(Number(e.target.value))} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500" />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">AI Provider</label>
            <select value={aiProvider} onChange={(e) => setAiProvider(e.target.value as AiProvider)} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500">
              <option value="openai">OpenAI</option>
              <option value="gemini">Google Gemini</option>
              <option value="anthropic">Anthropic</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Demo expiry</label>
            <input type="date" value={demoExpiresAt} onChange={(e) => setDemoExpiresAt(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500" />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">About organisation</label>
            <textarea rows={4} value={about} onChange={(e) => setAbout(e.target.value)} placeholder="Company description, ICP, value proposition..." className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 resize-none" />
          </div>

          <div className="flex items-center justify-between py-2">
            <div>
              <p className="text-sm font-medium text-gray-700">Active</p>
              <p className="text-xs text-gray-500">Inactive tenants cannot sign in</p>
            </div>
            <button type="button" onClick={() => setIsActive((v) => !v)} className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ${isActive ? 'bg-brand-600' : 'bg-gray-200'}`}>
              <span className={`inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ${isActive ? 'translate-x-5' : 'translate-x-0'}`} />
            </button>
          </div>

          <div className="flex gap-3 pt-2">
            <button type="button" onClick={onClose} className="flex-1 px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50">Cancel</button>
            <button onClick={() => mutation.mutate()} disabled={mutation.isPending} className="flex-1 px-4 py-2 text-sm font-medium text-white bg-brand-600 rounded-lg hover:bg-brand-700 disabled:opacity-50">
              {mutation.isPending ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// --- Edit User Modal ---

function EditUserModal({ user, tenantId, onClose }: { user: User; tenantId: string; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [fullName, setFullName] = useState(user.fullName ?? '');
  const [role, setRole] = useState(user.role);
  const [isActive, setIsActive] = useState(user.isActive);
  const [aboutMe, setAboutMe] = useState('');
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () =>
      tenantApi.updateUser(tenantId, user.id, {
        fullName: fullName.trim() || undefined,
        role,
        isActive,
        aboutMe: aboutMe.trim() || null,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['tenant-users', tenantId] });
      void queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      onClose();
    },
    onError: (err: Error) => setError(err.message),
  });

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-xl max-w-md w-full mx-4 p-6 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">Edit User</h2>
            <p className="text-sm text-gray-500">{user.email}</p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
        </div>

        {error && <div className="mb-4 bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-sm text-red-700">{error}</div>}

        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Full name</label>
            <input type="text" value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
            <input type="text" value={user.email} disabled className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm bg-gray-50 text-gray-400 cursor-not-allowed" />
            <p className="text-xs text-gray-400 mt-1">Email changes must be done via Supabase Auth.</p>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Role</label>
              <select value={role} onChange={(e) => setRole(e.target.value as User['role'])} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 bg-white">
                <option value="user">User</option>
                <option value="admin">Admin</option>
                <option value="owner">Owner</option>
                <option value="superadmin">Super Admin</option>
              </select>
            </div>
            <div className="flex flex-col justify-between">
              <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
              <button type="button" onClick={() => setIsActive((v) => !v)} className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-sm font-medium transition-colors ${isActive ? 'border-green-200 bg-green-50 text-green-700' : 'border-red-200 bg-red-50 text-red-700'}`}>
                <span className={`w-2 h-2 rounded-full ${isActive ? 'bg-green-500' : 'bg-red-500'}`} />
                {isActive ? 'Active' : 'Inactive'}
              </button>
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">About me</label>
            <textarea rows={3} value={aboutMe} onChange={(e) => setAboutMe(e.target.value)} placeholder="User's bio / context (leave blank to keep existing)" className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 resize-none" />
            <p className="text-xs text-gray-400 mt-1">Leave blank to keep current value. Enter text to overwrite.</p>
          </div>

          <div className="flex gap-3 pt-2">
            <button type="button" onClick={onClose} className="flex-1 px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50">Cancel</button>
            <button onClick={() => mutation.mutate()} disabled={mutation.isPending} className="flex-1 px-4 py-2 text-sm font-medium text-white bg-brand-600 rounded-lg hover:bg-brand-700 disabled:opacity-50">
              {mutation.isPending ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// --- Tenant Users Modal ---

function InviteUserModal({ tenantId, onClose }: { tenantId: string; onClose: () => void }) {
  const queryClient = useQueryClient();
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
          <h2 className="text-lg font-semibold text-gray-900">Invite User</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
        </div>

        {error && <div className="mb-4 bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-sm text-red-700">{error}</div>}

        <form onSubmit={(e) => { e.preventDefault(); setError(null); mutation.mutate(); }} className="space-y-4">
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
              <option value="user">User</option>
              <option value="admin">Admin</option>
              <option value="owner">Owner</option>
              <option value="superadmin">Super Admin</option>
            </select>
          </div>
          <div className="flex gap-3 pt-2">
            <button type="button" onClick={onClose} className="flex-1 px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50">Cancel</button>
            <button type="submit" disabled={mutation.isPending} className="flex-1 px-4 py-2 text-sm font-medium text-white bg-brand-600 rounded-lg hover:bg-brand-700 disabled:opacity-50">
              {mutation.isPending ? 'Inviting...' : 'Send Invite'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function TenantUsersModal({ tenant, onClose }: { tenant: Tenant; onClose: () => void }) {
  const queryClient = useQueryClient();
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
              <h2 className="text-lg font-semibold text-gray-900">Users — {tenant.name}</h2>
              <p className="text-xs text-gray-500 mt-0.5">{users.length} of {tenant.maxUsers} seats used</p>
            </div>
            <div className="flex items-center gap-2">
              <button onClick={() => setShowInvite(true)} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-brand-600 rounded-lg hover:bg-brand-700">
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
                Invite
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
              <div className="text-center py-12 text-sm text-gray-500">No users. Invite the first one.</div>
            ) : (
              <table className="w-full text-sm">
                <thead className="bg-gray-50 border-b border-gray-200 sticky top-0">
                  <tr>
                    <th className="text-left px-4 py-3 font-medium text-gray-500">Name</th>
                    <th className="text-left px-4 py-3 font-medium text-gray-500">Email</th>
                    <th className="text-left px-4 py-3 font-medium text-gray-500">Role</th>
                    <th className="text-left px-4 py-3 font-medium text-gray-500">Status</th>
                    <th className="text-left px-4 py-3 font-medium text-gray-500">Last seen</th>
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
                        {user.lastSeenAt ? new Date(user.lastSeenAt).toLocaleDateString() : 'Never'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => setEditingUser(user)}
                            className="text-xs font-medium px-2.5 py-1 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50"
                          >
                            Edit
                          </button>
                          <button
                            onClick={() => toggleMutation.mutate({ userId: user.id, isActive: !user.isActive })}
                            className={`text-xs font-medium px-2.5 py-1 rounded-lg border transition-colors ${user.isActive ? 'border-red-200 text-red-600 hover:bg-red-50' : 'border-green-200 text-green-700 hover:bg-green-50'}`}
                          >
                            {user.isActive ? 'Deactivate' : 'Activate'}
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

// --- Tenant AI Keys Modal ---

function TenantAiKeysModal({ tenant, onClose }: { tenant: Tenant; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [openaiKey, setOpenaiKey] = useState('');
  const [geminiKey, setGeminiKey] = useState('');
  const [anthropicKey, setAnthropicKey] = useState('');
  const [showKeys, setShowKeys] = useState<Record<string, boolean>>({});
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { data: keyStatus } = useQuery({
    queryKey: ['ai-key-status', tenant.id],
    queryFn: () => tenantApi.getAiKeyStatus(tenant.id),
  });

  const saveMutation = useMutation({
    mutationFn: () =>
      tenantApi.setAiKeys(tenant.id, {
        openaiKey: openaiKey || undefined,
        geminiKey: geminiKey || undefined,
        anthropicKey: anthropicKey || undefined,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['ai-key-status', tenant.id] });
      setSaved(true);
      setError(null);
      setTimeout(() => setSaved(false), 3000);
    },
    onError: (err: Error) => setError(err.message),
  });

  const toggleShow = (id: string) => setShowKeys((prev) => ({ ...prev, [id]: !prev[id] }));

  const fields = [
    { id: 'openai', label: 'OpenAI API Key', value: openaiKey, set: setOpenaiKey, placeholder: 'sk-...', isSet: keyStatus?.openai },
    { id: 'gemini', label: 'Google Gemini API Key', value: geminiKey, set: setGeminiKey, placeholder: 'AIza...', isSet: keyStatus?.gemini },
    { id: 'anthropic', label: 'Anthropic API Key', value: anthropicKey, set: setAnthropicKey, placeholder: 'sk-ant-...', isSet: keyStatus?.anthropic },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full mx-4 p-6" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-2">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">AI Provider Keys</h2>
            <p className="text-sm text-gray-500">{tenant.name}</p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
        </div>

        <p className="text-xs text-gray-500 mb-5">Keys are encrypted at rest. Leave blank to keep existing. Platform fallback keys apply when no tenant key is set.</p>

        {error && <div className="mb-4 bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-sm text-red-700">{error}</div>}
        {saved && <div className="mb-4 bg-green-50 border border-green-200 rounded-lg px-3 py-2 text-sm text-green-700">Keys saved successfully.</div>}

        <div className="space-y-5">
          {fields.map(({ id, label, value, set, placeholder, isSet }) => (
            <div key={id}>
              <div className="flex items-center justify-between mb-1">
                <label className="text-sm font-medium text-gray-700">{label}</label>
                {isSet !== undefined && (
                  <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${isSet ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                    {isSet ? 'Key set' : 'Not set'}
                  </span>
                )}
              </div>
              <div className="relative">
                <input
                  type={showKeys[id] ? 'text' : 'password'}
                  value={value}
                  onChange={(e) => set(e.target.value)}
                  placeholder={isSet ? '••••••••••••••••' : placeholder}
                  className="w-full px-3 py-2.5 pr-10 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 font-mono"
                />
                <button type="button" onClick={() => toggleShow(id)} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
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

        <div className="flex gap-3 mt-6">
          <button type="button" onClick={onClose} className="flex-1 px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50">Cancel</button>
          <button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending} className="flex-1 px-4 py-2 text-sm font-medium text-white bg-brand-600 rounded-lg hover:bg-brand-700 disabled:opacity-50">
            {saveMutation.isPending ? 'Saving...' : 'Save Keys'}
          </button>
        </div>
      </div>
    </div>
  );
}

// --- Tenants Tab ---

function TenantsTab() {
  const [showNewModal, setShowNewModal] = useState(false);
  const [editingTenant, setEditingTenant] = useState<Tenant | null>(null);
  const [usersTenant, setUsersTenant] = useState<Tenant | null>(null);
  const [keysTenant, setKeysTenant] = useState<Tenant | null>(null);

  const { data: tenants = [], isLoading } = useQuery({
    queryKey: ['tenants'],
    queryFn: () => tenantApi.list(),
  });

  const activeTenants = tenants.filter((t: Tenant) => t.isActive).length;

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div className="flex gap-6">
          <div className="bg-white border border-gray-200 rounded-xl px-5 py-3">
            <p className="text-xs text-gray-500">Total tenants</p>
            <p className="text-2xl font-bold text-gray-900">{tenants.length}</p>
          </div>
          <div className="bg-white border border-gray-200 rounded-xl px-5 py-3">
            <p className="text-xs text-gray-500">Active</p>
            <p className="text-2xl font-bold text-green-600">{activeTenants}</p>
          </div>
          <div className="bg-white border border-gray-200 rounded-xl px-5 py-3">
            <p className="text-xs text-gray-500">Inactive</p>
            <p className="text-2xl font-bold text-gray-400">{tenants.length - activeTenants}</p>
          </div>
        </div>
        <button
          onClick={() => setShowNewModal(true)}
          className="inline-flex items-center gap-2 px-4 py-2 bg-brand-600 text-white text-sm font-medium rounded-lg hover:bg-brand-700"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
          New Tenant
        </button>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16"><div className="w-6 h-6 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" /></div>
      ) : tenants.length === 0 ? (
        <div className="text-center py-16 text-sm text-gray-500">No tenants yet. Create the first one.</div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="text-left px-4 py-3 font-medium text-gray-500">Name</th>
                <th className="text-left px-4 py-3 font-medium text-gray-500">Slug</th>
                <th className="text-left px-4 py-3 font-medium text-gray-500">Plan</th>
                <th className="text-left px-4 py-3 font-medium text-gray-500">Status</th>
                <th className="text-left px-4 py-3 font-medium text-gray-500">Provider</th>
                <th className="text-left px-4 py-3 font-medium text-gray-500">Users</th>
                <th className="text-left px-4 py-3 font-medium text-gray-500">Created</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {tenants.map((tenant: Tenant) => (
                <tr key={tenant.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 font-medium text-gray-900">{tenant.name}</td>
                  <td className="px-4 py-3 text-gray-500 font-mono text-xs">{tenant.slug}</td>
                  <td className="px-4 py-3"><PlanBadge plan={tenant.plan} /></td>
                  <td className="px-4 py-3"><StatusBadge active={tenant.isActive} /></td>
                  <td className="px-4 py-3 text-gray-500 capitalize">{tenant.aiProvider}</td>
                  <td className="px-4 py-3 text-gray-500 text-xs">
                    {Array.isArray((tenant as unknown as { users: { count: number }[] }).users)
                      ? (tenant as unknown as { users: { count: number }[] }).users[0]?.count ?? 0
                      : '—'}{' '}
                    / {tenant.maxUsers}
                  </td>
                  <td className="px-4 py-3 text-gray-500">{new Date(tenant.createdAt).toLocaleDateString()}</td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-1">
                      <button onClick={() => setUsersTenant(tenant)} className="text-xs font-medium px-2.5 py-1 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50">Users</button>
                      <button onClick={() => setKeysTenant(tenant)} className="text-xs font-medium px-2.5 py-1 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50">Keys</button>
                      <button onClick={() => setEditingTenant(tenant)} className="text-xs font-medium px-2.5 py-1 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50">Edit</button>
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

// --- Assign Orphaned User Modal ---

function AssignUserModal({
  user,
  tenants,
  onClose,
}: {
  user: { id: string; email: string; fullName: string | null };
  tenants: Tenant[];
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [tenantId, setTenantId] = useState(tenants[0]?.id ?? '');
  const [role, setRole] = useState('user');
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () =>
      tenantApi.assignOrphanedUser(user.id, {
        tenantId,
        role,
        fullName: user.fullName ?? undefined,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      onClose();
    },
    onError: (err: Error) => setError(err.message),
  });

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-xl max-w-md w-full mx-4 p-6" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">Assign to Tenant</h2>
            <p className="text-sm text-gray-500">{user.email}</p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
        </div>

        {error && <div className="mb-4 bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-sm text-red-700">{error}</div>}

        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Tenant</label>
            <select value={tenantId} onChange={(e) => setTenantId(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 bg-white">
              {tenants.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Role</label>
            <select value={role} onChange={(e) => setRole(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 bg-white">
              <option value="user">User</option>
              <option value="admin">Admin</option>
              <option value="owner">Owner</option>
              <option value="superadmin">Super Admin</option>
            </select>
          </div>
        </div>

        <div className="flex gap-3 mt-6">
          <button type="button" onClick={onClose} className="flex-1 px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50">Cancel</button>
          <button onClick={() => mutation.mutate()} disabled={mutation.isPending || !tenantId} className="flex-1 px-4 py-2 text-sm font-medium text-white bg-brand-600 rounded-lg hover:bg-brand-700 disabled:opacity-50">
            {mutation.isPending ? 'Assigning...' : 'Assign'}
          </button>
        </div>
      </div>
    </div>
  );
}

// --- Invite User (Global, with tenant selector) Modal ---

function InviteUserGlobalModal({ tenants, onClose }: { tenants: Tenant[]; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [tenantId, setTenantId] = useState(tenants[0]?.id ?? '');
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState('user');
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () => tenantApi.inviteUser(tenantId, { email, fullName, role }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin-users'] });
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
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
        </div>

        {error && <div className="mb-4 bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-sm text-red-700">{error}</div>}

        <form onSubmit={(e) => { e.preventDefault(); setError(null); mutation.mutate(); }} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Tenant</label>
            <select
              required
              value={tenantId}
              onChange={(e) => setTenantId(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 bg-white"
            >
              {tenants.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </div>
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
              <option value="user">User</option>
              <option value="admin">Admin</option>
              <option value="owner">Owner</option>
              <option value="superadmin">Super Admin</option>
            </select>
          </div>
          <div className="flex gap-3 pt-2">
            <button type="button" onClick={onClose} className="flex-1 px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50">Cancel</button>
            <button type="submit" disabled={mutation.isPending || !tenantId} className="flex-1 px-4 py-2 text-sm font-medium text-white bg-brand-600 rounded-lg hover:bg-brand-700 disabled:opacity-50">
              {mutation.isPending ? 'Inviting...' : 'Send Invite'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// --- Users Tab ---

type UserWithTenant = User & {
  tenantId: string | null;
  tenantName: string | null;
  tenantSlug: string | null;
  tenantPlan: string | null;
  isOrphaned?: boolean;
};

function UsersTab({ tenants }: { tenants: Tenant[] }) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [tenantFilter, setTenantFilter] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [assigningUser, setAssigningUser] = useState<UserWithTenant | null>(null);
  const [editingUser, setEditingUser] = useState<UserWithTenant | null>(null);
  const [showInviteModal, setShowInviteModal] = useState(false);

  const { data: allUsers = [], isLoading } = useQuery({
    queryKey: ['admin-users'],
    queryFn: () => tenantApi.listAllUsers(),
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
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['admin-users'] }),
  });

  const roleMutation = useMutation({
    mutationFn: ({ tenantId, userId, role }: { tenantId: string; userId: string; role: string }) =>
      tenantApi.updateUser(tenantId, userId, { role }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['admin-users'] }),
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
            placeholder="Search by name or email..."
            className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
          />
        </div>
        <select value={tenantFilter} onChange={(e) => setTenantFilter(e.target.value)} className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 bg-white">
          <option value="">All tenants</option>
          {tenants.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
        <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 bg-white">
          <option value="">All roles</option>
          <option value="superadmin">Super Admin</option>
          <option value="owner">Owner</option>
          <option value="admin">Admin</option>
          <option value="user">User</option>
        </select>
        <span className="text-sm text-gray-500 whitespace-nowrap">{filtered.length} user{filtered.length !== 1 ? 's' : ''}</span>
        <button
          onClick={() => setShowInviteModal(true)}
          disabled={tenants.length === 0}
          className="inline-flex items-center gap-2 px-4 py-2 bg-brand-600 text-white text-sm font-medium rounded-lg hover:bg-brand-700 disabled:opacity-50 whitespace-nowrap ml-auto"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
          Invite User
        </button>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16"><div className="w-6 h-6 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" /></div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16 text-sm text-gray-500">No users match your filters.</div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="text-left px-4 py-3 font-medium text-gray-500">Name</th>
                <th className="text-left px-4 py-3 font-medium text-gray-500">Email</th>
                <th className="text-left px-4 py-3 font-medium text-gray-500">Tenant</th>
                <th className="text-left px-4 py-3 font-medium text-gray-500">Role</th>
                <th className="text-left px-4 py-3 font-medium text-gray-500">Status</th>
                <th className="text-left px-4 py-3 font-medium text-gray-500">Last seen</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filtered.map((user: UserWithTenant) => (
                <tr key={user.id} className={`hover:bg-gray-50 ${user.isOrphaned ? 'opacity-60' : ''}`}>
                  <td className="px-4 py-3 font-medium text-gray-900">{user.fullName ?? '—'}</td>
                  <td className="px-4 py-3 text-gray-600 text-xs">{user.email}</td>
                  <td className="px-4 py-3">
                    {user.isOrphaned ? (
                      <span className="text-xs text-amber-600 font-medium bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">No tenant</span>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <span className="text-gray-700 text-xs">{user.tenantName ?? '—'}</span>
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
                      ? <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-700">Auth only</span>
                      : <StatusBadge active={user.isActive} />
                    }
                  </td>
                  <td className="px-4 py-3 text-gray-500 text-xs">
                    {user.lastSeenAt ? new Date(user.lastSeenAt).toLocaleDateString() : 'Never'}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-1">
                      {user.isOrphaned ? (
                        <button
                          onClick={() => setAssigningUser(user)}
                          className="text-xs font-medium px-2.5 py-1 rounded-lg border border-brand-200 text-brand-600 hover:bg-brand-50 transition-colors"
                        >
                          Assign
                        </button>
                      ) : user.tenantId ? (
                        <>
                          <button
                            onClick={() => setEditingUser(user)}
                            className="text-xs font-medium px-2.5 py-1 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50"
                          >
                            Edit
                          </button>
                          <button
                            onClick={() => toggleMutation.mutate({ tenantId: user.tenantId!, userId: user.id, isActive: !user.isActive })}
                            className={`text-xs font-medium px-2.5 py-1 rounded-lg border transition-colors ${user.isActive ? 'border-red-200 text-red-600 hover:bg-red-50' : 'border-green-200 text-green-700 hover:bg-green-50'}`}
                          >
                            {user.isActive ? 'Deactivate' : 'Activate'}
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

// --- Usage Tab ---

interface UsageRow {
  tenant_id: string;
  date: string;
  emails_generated: number;
  signals_researched: number;
  calls_completed: number;
  tokens_in: number;
  tokens_out: number;
  active_users: number;
  tenants: { name: string; slug: string; plan: string } | null;
}

interface TenantUsageSummary {
  tenantId: string;
  tenantName: string;
  tenantPlan: string;
  emails: number;
  researches: number;
  calls: number;
  tokensIn: number;
  tokensOut: number;
  activeUsers: number;
}

function UsageTab() {
  const { data: rawUsage = [], isLoading } = useQuery({
    queryKey: ['admin-usage'],
    queryFn: () => usageApi.getAdminUsage(),
  });

  const summaries = useMemo<TenantUsageSummary[]>(() => {
    const map = new Map<string, TenantUsageSummary>();
    for (const row of rawUsage as UsageRow[]) {
      const existing = map.get(row.tenant_id);
      if (existing) {
        existing.emails += row.emails_generated ?? 0;
        existing.researches += row.signals_researched ?? 0;
        existing.calls += row.calls_completed ?? 0;
        existing.tokensIn += row.tokens_in ?? 0;
        existing.tokensOut += row.tokens_out ?? 0;
        existing.activeUsers = Math.max(existing.activeUsers, row.active_users ?? 0);
      } else {
        map.set(row.tenant_id, {
          tenantId: row.tenant_id,
          tenantName: row.tenants?.name ?? row.tenant_id,
          tenantPlan: row.tenants?.plan ?? '—',
          emails: row.emails_generated ?? 0,
          researches: row.signals_researched ?? 0,
          calls: row.calls_completed ?? 0,
          tokensIn: row.tokens_in ?? 0,
          tokensOut: row.tokens_out ?? 0,
          activeUsers: row.active_users ?? 0,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.emails + b.calls - a.emails - a.calls);
  }, [rawUsage]);

  const totals = useMemo(() => summaries.reduce(
    (acc, s) => ({
      emails: acc.emails + s.emails,
      researches: acc.researches + s.researches,
      calls: acc.calls + s.calls,
      tokens: acc.tokens + s.tokensIn + s.tokensOut,
    }),
    { emails: 0, researches: 0, calls: 0, tokens: 0 },
  ), [summaries]);

  return (
    <div>
      <div className="flex gap-4 mb-6">
        {[
          { label: 'Emails generated', value: totals.emails },
          { label: 'Researches', value: totals.researches },
          { label: 'Calls completed', value: totals.calls },
          { label: 'Total tokens', value: totals.tokens.toLocaleString() },
        ].map(({ label, value }) => (
          <div key={label} className="bg-white border border-gray-200 rounded-xl px-5 py-3 flex-1">
            <p className="text-xs text-gray-500">{label} (30d)</p>
            <p className="text-2xl font-bold text-gray-900">{value}</p>
          </div>
        ))}
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16"><div className="w-6 h-6 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" /></div>
      ) : summaries.length === 0 ? (
        <div className="text-center py-16 text-sm text-gray-500">No usage data in the last 30 days.</div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="text-left px-4 py-3 font-medium text-gray-500">Tenant</th>
                <th className="text-left px-4 py-3 font-medium text-gray-500">Plan</th>
                <th className="text-right px-4 py-3 font-medium text-gray-500">Emails</th>
                <th className="text-right px-4 py-3 font-medium text-gray-500">Researches</th>
                <th className="text-right px-4 py-3 font-medium text-gray-500">Calls</th>
                <th className="text-right px-4 py-3 font-medium text-gray-500">Tokens (in+out)</th>
                <th className="text-right px-4 py-3 font-medium text-gray-500">Peak active users</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {summaries.map((s) => (
                <tr key={s.tenantId} className="hover:bg-gray-50">
                  <td className="px-4 py-3 font-medium text-gray-900">{s.tenantName}</td>
                  <td className="px-4 py-3"><PlanBadge plan={s.tenantPlan} /></td>
                  <td className="px-4 py-3 text-right text-gray-700">{s.emails}</td>
                  <td className="px-4 py-3 text-right text-gray-700">{s.researches}</td>
                  <td className="px-4 py-3 text-right text-gray-700">{s.calls}</td>
                  <td className="px-4 py-3 text-right text-gray-700">{(s.tokensIn + s.tokensOut).toLocaleString()}</td>
                  <td className="px-4 py-3 text-right text-gray-700">{s.activeUsers}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// --- Main SuperAdminPage ---

export function SuperAdminPage() {
  const navigate = useNavigate();
  const { role } = useTenant();
  const [activeTab, setActiveTab] = useState<SuperAdminTab>('tenants');

  const { data: tenants = [] } = useQuery({
    queryKey: ['tenants'],
    queryFn: () => tenantApi.list(),
  });

  const tabs: { id: SuperAdminTab; label: string }[] = [
    { id: 'tenants', label: 'Tenants' },
    { id: 'users', label: 'Users' },
    { id: 'usage', label: 'Usage' },
  ];

  if (role !== 'superadmin') {
    return (
      <div className="max-w-7xl mx-auto px-4 py-16 text-center">
        <p className="text-lg font-semibold text-gray-900">Access denied</p>
        <p className="text-sm text-gray-500 mt-1">Super-admin access required.</p>
        <button onClick={() => navigate('/generate')} className="mt-4 text-sm text-brand-600 hover:underline">Go to dashboard</button>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Super Admin</h1>
        <p className="text-sm text-gray-500 mt-1">Platform administration</p>
      </div>

      <div className="border-b border-gray-200 mb-6">
        <nav className="flex gap-6">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id)}
              className={`pb-3 text-sm font-medium border-b-2 transition-colors ${activeTab === t.id ? 'border-brand-600 text-brand-600' : 'border-transparent text-gray-500 hover:text-gray-900'}`}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </div>

      {activeTab === 'tenants' && <TenantsTab />}
      {activeTab === 'users' && <UsersTab tenants={tenants as Tenant[]} />}
      {activeTab === 'usage' && <UsageTab />}
    </div>
  );
}
