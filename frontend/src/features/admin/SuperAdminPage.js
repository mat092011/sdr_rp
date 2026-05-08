import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { tenantApi, usageApi } from '../../api/gateway';
const PLAN_COLORS = {
    demo: 'bg-amber-100 text-amber-700',
    starter: 'bg-blue-100 text-blue-700',
    pro: 'bg-indigo-100 text-indigo-700',
    enterprise: 'bg-purple-100 text-purple-700',
};
function PlanBadge({ plan }) {
    const color = PLAN_COLORS[plan] ?? 'bg-gray-100 text-gray-600';
    return (_jsx("span", { className: `inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${color}`, children: plan.charAt(0).toUpperCase() + plan.slice(1) }));
}
function StatusBadge({ active }) {
    return (_jsx("span", { className: `inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${active ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-600'}`, children: active ? 'Active' : 'Inactive' }));
}
function NewTenantModal({ onClose }) {
    const queryClient = useQueryClient();
    const [form, setForm] = useState({
        name: '',
        slug: '',
        plan: 'demo',
        ownerEmail: '',
        ownerName: '',
        maxUsers: 5,
        aiProvider: 'openai',
    });
    const [error, setError] = useState(null);
    const set = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));
    const autoSlug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const mutation = useMutation({
        mutationFn: () => tenantApi.create({ ...form }),
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: ['tenants'] });
            onClose();
        },
        onError: (err) => setError(err.message),
    });
    return (_jsx("div", { className: "fixed inset-0 z-50 flex items-center justify-center bg-black/50", onClick: onClose, children: _jsxs("div", { className: "bg-white rounded-2xl shadow-xl max-w-lg w-full mx-4 p-6 max-h-[90vh] overflow-y-auto", onClick: (e) => e.stopPropagation(), children: [_jsxs("div", { className: "flex items-center justify-between mb-6", children: [_jsx("h2", { className: "text-lg font-semibold text-gray-900", children: "New Tenant" }), _jsx("button", { onClick: onClose, className: "text-gray-400 hover:text-gray-600", children: _jsx("svg", { className: "w-5 h-5", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: _jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M6 18L18 6M6 6l12 12" }) }) })] }), error && _jsx("div", { className: "mb-4 bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-sm text-red-700", children: error }), _jsxs("form", { onSubmit: (e) => { e.preventDefault(); setError(null); mutation.mutate(); }, className: "space-y-4", children: [_jsxs("div", { className: "grid grid-cols-2 gap-4", children: [_jsxs("div", { className: "col-span-2", children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-1", children: "Company name" }), _jsx("input", { type: "text", required: true, value: form.name, onChange: (e) => { set('name', e.target.value); if (!form.slug)
                                                set('slug', autoSlug(e.target.value)); }, placeholder: "Acme Corp", className: "w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500" })] }), _jsxs("div", { className: "col-span-2", children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-1", children: "Slug" }), _jsx("input", { type: "text", required: true, value: form.slug, onChange: (e) => set('slug', e.target.value), placeholder: "acme-corp", pattern: "[a-z0-9\\-]+", className: "w-full px-3 py-2 border border-gray-300 rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-brand-500" }), _jsx("p", { className: "text-xs text-gray-400 mt-1", children: "Lowercase letters, numbers, and hyphens only." })] }), _jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-1", children: "Plan" }), _jsxs("select", { value: form.plan, onChange: (e) => set('plan', e.target.value), className: "w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500", children: [_jsx("option", { value: "demo", children: "Demo" }), _jsx("option", { value: "starter", children: "Starter" }), _jsx("option", { value: "pro", children: "Pro" }), _jsx("option", { value: "enterprise", children: "Enterprise" })] })] }), _jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-1", children: "Max users" }), _jsx("input", { type: "number", min: 1, max: 500, value: form.maxUsers, onChange: (e) => set('maxUsers', Number(e.target.value)), className: "w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500" })] }), _jsxs("div", { className: "col-span-2", children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-1", children: "AI Provider" }), _jsxs("select", { value: form.aiProvider, onChange: (e) => set('aiProvider', e.target.value), className: "w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500", children: [_jsx("option", { value: "openai", children: "OpenAI" }), _jsx("option", { value: "gemini", children: "Google Gemini" }), _jsx("option", { value: "anthropic", children: "Anthropic" })] })] })] }), _jsxs("div", { className: "border-t border-gray-100 pt-4", children: [_jsx("p", { className: "text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3", children: "Owner Account" }), _jsxs("div", { className: "space-y-3", children: [_jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-1", children: "Owner name" }), _jsx("input", { type: "text", required: true, value: form.ownerName, onChange: (e) => set('ownerName', e.target.value), placeholder: "Jane Smith", className: "w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500" })] }), _jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-1", children: "Owner email" }), _jsx("input", { type: "email", required: true, value: form.ownerEmail, onChange: (e) => set('ownerEmail', e.target.value), placeholder: "jane@acme.com", className: "w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500" })] })] })] }), _jsxs("div", { className: "flex gap-3 pt-2", children: [_jsx("button", { type: "button", onClick: onClose, className: "flex-1 px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50", children: "Cancel" }), _jsx("button", { type: "submit", disabled: mutation.isPending, className: "flex-1 px-4 py-2 text-sm font-medium text-white bg-brand-600 rounded-lg hover:bg-brand-700 disabled:opacity-50", children: mutation.isPending ? 'Creating...' : 'Create Tenant' })] })] })] }) }));
}
// --- Edit Tenant Modal ---
function EditTenantModal({ tenant, onClose }) {
    const queryClient = useQueryClient();
    const [name, setName] = useState(tenant.name);
    const [slug, setSlug] = useState(tenant.slug);
    const [plan, setPlan] = useState(tenant.plan);
    const [isActive, setIsActive] = useState(tenant.isActive);
    const [demoExpiresAt, setDemoExpiresAt] = useState(tenant.demoExpiresAt ? tenant.demoExpiresAt.slice(0, 10) : '');
    const [maxUsers, setMaxUsers] = useState(tenant.maxUsers);
    const [aiProvider, setAiProvider] = useState(tenant.aiProvider);
    const [about, setAbout] = useState(tenant.about ?? '');
    const [error, setError] = useState(null);
    const mutation = useMutation({
        mutationFn: () => tenantApi.update(tenant.id, {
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
        onError: (err) => setError(err.message),
    });
    return (_jsx("div", { className: "fixed inset-0 z-50 flex items-center justify-center bg-black/50", onClick: onClose, children: _jsxs("div", { className: "bg-white rounded-2xl shadow-xl max-w-lg w-full mx-4 p-6 max-h-[90vh] overflow-y-auto", onClick: (e) => e.stopPropagation(), children: [_jsxs("div", { className: "flex items-center justify-between mb-6", children: [_jsxs("div", { children: [_jsx("h2", { className: "text-lg font-semibold text-gray-900", children: "Edit Tenant" }), _jsxs("p", { className: "text-sm text-gray-500 font-mono", children: [tenant.id.slice(0, 8), "\u2026"] })] }), _jsx("button", { onClick: onClose, className: "text-gray-400 hover:text-gray-600", children: _jsx("svg", { className: "w-5 h-5", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: _jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M6 18L18 6M6 6l12 12" }) }) })] }), error && _jsx("div", { className: "mb-4 bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-sm text-red-700", children: error }), _jsxs("div", { className: "space-y-4", children: [_jsxs("div", { className: "grid grid-cols-2 gap-4", children: [_jsxs("div", { className: "col-span-2", children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-1", children: "Company name" }), _jsx("input", { type: "text", value: name, onChange: (e) => setName(e.target.value), className: "w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500" })] }), _jsxs("div", { className: "col-span-2", children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-1", children: "Slug" }), _jsx("input", { type: "text", value: slug, onChange: (e) => setSlug(e.target.value), pattern: "[a-z0-9\\-]+", className: "w-full px-3 py-2 border border-gray-300 rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-brand-500" }), _jsx("p", { className: "text-xs text-amber-600 mt-1", children: "Warning: changing slug may break existing bookmarks or integrations." })] }), _jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-1", children: "Plan" }), _jsxs("select", { value: plan, onChange: (e) => setPlan(e.target.value), className: "w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500", children: [_jsx("option", { value: "demo", children: "Demo" }), _jsx("option", { value: "starter", children: "Starter" }), _jsx("option", { value: "pro", children: "Pro" }), _jsx("option", { value: "enterprise", children: "Enterprise" })] })] }), _jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-1", children: "Max users" }), _jsx("input", { type: "number", min: 1, max: 500, value: maxUsers, onChange: (e) => setMaxUsers(Number(e.target.value)), className: "w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500" })] })] }), _jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-1", children: "AI Provider" }), _jsxs("select", { value: aiProvider, onChange: (e) => setAiProvider(e.target.value), className: "w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500", children: [_jsx("option", { value: "openai", children: "OpenAI" }), _jsx("option", { value: "gemini", children: "Google Gemini" }), _jsx("option", { value: "anthropic", children: "Anthropic" })] })] }), _jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-1", children: "Demo expiry" }), _jsx("input", { type: "date", value: demoExpiresAt, onChange: (e) => setDemoExpiresAt(e.target.value), className: "w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500" })] }), _jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-1", children: "About organisation" }), _jsx("textarea", { rows: 4, value: about, onChange: (e) => setAbout(e.target.value), placeholder: "Company description, ICP, value proposition...", className: "w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 resize-none" })] }), _jsxs("div", { className: "flex items-center justify-between py-2", children: [_jsxs("div", { children: [_jsx("p", { className: "text-sm font-medium text-gray-700", children: "Active" }), _jsx("p", { className: "text-xs text-gray-500", children: "Inactive tenants cannot sign in" })] }), _jsx("button", { type: "button", onClick: () => setIsActive((v) => !v), className: `relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ${isActive ? 'bg-brand-600' : 'bg-gray-200'}`, children: _jsx("span", { className: `inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ${isActive ? 'translate-x-5' : 'translate-x-0'}` }) })] }), _jsxs("div", { className: "flex gap-3 pt-2", children: [_jsx("button", { type: "button", onClick: onClose, className: "flex-1 px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50", children: "Cancel" }), _jsx("button", { onClick: () => mutation.mutate(), disabled: mutation.isPending, className: "flex-1 px-4 py-2 text-sm font-medium text-white bg-brand-600 rounded-lg hover:bg-brand-700 disabled:opacity-50", children: mutation.isPending ? 'Saving...' : 'Save Changes' })] })] })] }) }));
}
// --- Edit User Modal ---
function EditUserModal({ user, tenantId, onClose }) {
    const queryClient = useQueryClient();
    const [fullName, setFullName] = useState(user.fullName ?? '');
    const [role, setRole] = useState(user.role);
    const [isActive, setIsActive] = useState(user.isActive);
    const [aboutMe, setAboutMe] = useState('');
    const [error, setError] = useState(null);
    const mutation = useMutation({
        mutationFn: () => tenantApi.updateUser(tenantId, user.id, {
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
        onError: (err) => setError(err.message),
    });
    return (_jsx("div", { className: "fixed inset-0 z-[70] flex items-center justify-center bg-black/50", onClick: onClose, children: _jsxs("div", { className: "bg-white rounded-2xl shadow-xl max-w-md w-full mx-4 p-6 max-h-[90vh] overflow-y-auto", onClick: (e) => e.stopPropagation(), children: [_jsxs("div", { className: "flex items-center justify-between mb-6", children: [_jsxs("div", { children: [_jsx("h2", { className: "text-lg font-semibold text-gray-900", children: "Edit User" }), _jsx("p", { className: "text-sm text-gray-500", children: user.email })] }), _jsx("button", { onClick: onClose, className: "text-gray-400 hover:text-gray-600", children: _jsx("svg", { className: "w-5 h-5", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: _jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M6 18L18 6M6 6l12 12" }) }) })] }), error && _jsx("div", { className: "mb-4 bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-sm text-red-700", children: error }), _jsxs("div", { className: "space-y-4", children: [_jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-1", children: "Full name" }), _jsx("input", { type: "text", value: fullName, onChange: (e) => setFullName(e.target.value), className: "w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500" })] }), _jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-1", children: "Email" }), _jsx("input", { type: "text", value: user.email, disabled: true, className: "w-full px-3 py-2 border border-gray-200 rounded-lg text-sm bg-gray-50 text-gray-400 cursor-not-allowed" }), _jsx("p", { className: "text-xs text-gray-400 mt-1", children: "Email changes must be done via Supabase Auth." })] }), _jsxs("div", { className: "grid grid-cols-2 gap-4", children: [_jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-1", children: "Role" }), _jsxs("select", { value: role, onChange: (e) => setRole(e.target.value), className: "w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 bg-white", children: [_jsx("option", { value: "user", children: "User" }), _jsx("option", { value: "admin", children: "Admin" }), _jsx("option", { value: "owner", children: "Owner" }), _jsx("option", { value: "superadmin", children: "Super Admin" })] })] }), _jsxs("div", { className: "flex flex-col justify-between", children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-1", children: "Status" }), _jsxs("button", { type: "button", onClick: () => setIsActive((v) => !v), className: `flex items-center gap-2 px-3 py-2 rounded-lg border text-sm font-medium transition-colors ${isActive ? 'border-green-200 bg-green-50 text-green-700' : 'border-red-200 bg-red-50 text-red-700'}`, children: [_jsx("span", { className: `w-2 h-2 rounded-full ${isActive ? 'bg-green-500' : 'bg-red-500'}` }), isActive ? 'Active' : 'Inactive'] })] })] }), _jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-1", children: "About me" }), _jsx("textarea", { rows: 3, value: aboutMe, onChange: (e) => setAboutMe(e.target.value), placeholder: "User's bio / context (leave blank to keep existing)", className: "w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 resize-none" }), _jsx("p", { className: "text-xs text-gray-400 mt-1", children: "Leave blank to keep current value. Enter text to overwrite." })] }), _jsxs("div", { className: "flex gap-3 pt-2", children: [_jsx("button", { type: "button", onClick: onClose, className: "flex-1 px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50", children: "Cancel" }), _jsx("button", { onClick: () => mutation.mutate(), disabled: mutation.isPending, className: "flex-1 px-4 py-2 text-sm font-medium text-white bg-brand-600 rounded-lg hover:bg-brand-700 disabled:opacity-50", children: mutation.isPending ? 'Saving...' : 'Save Changes' })] })] })] }) }));
}
// --- Tenant Users Modal ---
function InviteUserModal({ tenantId, onClose }) {
    const queryClient = useQueryClient();
    const [email, setEmail] = useState('');
    const [fullName, setFullName] = useState('');
    const [role, setRole] = useState('user');
    const [error, setError] = useState(null);
    const mutation = useMutation({
        mutationFn: () => tenantApi.inviteUser(tenantId, { email, fullName, role }),
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: ['tenant-users', tenantId] });
            onClose();
        },
        onError: (err) => setError(err.message),
    });
    return (_jsx("div", { className: "fixed inset-0 z-[60] flex items-center justify-center bg-black/50", onClick: onClose, children: _jsxs("div", { className: "bg-white rounded-2xl shadow-xl max-w-md w-full mx-4 p-6", onClick: (e) => e.stopPropagation(), children: [_jsxs("div", { className: "flex items-center justify-between mb-6", children: [_jsx("h2", { className: "text-lg font-semibold text-gray-900", children: "Invite User" }), _jsx("button", { onClick: onClose, className: "text-gray-400 hover:text-gray-600", children: _jsx("svg", { className: "w-5 h-5", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: _jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M6 18L18 6M6 6l12 12" }) }) })] }), error && _jsx("div", { className: "mb-4 bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-sm text-red-700", children: error }), _jsxs("form", { onSubmit: (e) => { e.preventDefault(); setError(null); mutation.mutate(); }, className: "space-y-4", children: [_jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-1", children: "Full name" }), _jsx("input", { type: "text", required: true, value: fullName, onChange: (e) => setFullName(e.target.value), placeholder: "Jane Smith", className: "w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500" })] }), _jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-1", children: "Email" }), _jsx("input", { type: "email", required: true, value: email, onChange: (e) => setEmail(e.target.value), placeholder: "jane@company.com", className: "w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500" })] }), _jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-1", children: "Role" }), _jsxs("select", { value: role, onChange: (e) => setRole(e.target.value), className: "w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500", children: [_jsx("option", { value: "user", children: "User" }), _jsx("option", { value: "admin", children: "Admin" }), _jsx("option", { value: "owner", children: "Owner" }), _jsx("option", { value: "superadmin", children: "Super Admin" })] })] }), _jsxs("div", { className: "flex gap-3 pt-2", children: [_jsx("button", { type: "button", onClick: onClose, className: "flex-1 px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50", children: "Cancel" }), _jsx("button", { type: "submit", disabled: mutation.isPending, className: "flex-1 px-4 py-2 text-sm font-medium text-white bg-brand-600 rounded-lg hover:bg-brand-700 disabled:opacity-50", children: mutation.isPending ? 'Inviting...' : 'Send Invite' })] })] })] }) }));
}
function TenantUsersModal({ tenant, onClose }) {
    const queryClient = useQueryClient();
    const [showInvite, setShowInvite] = useState(false);
    const [editingUser, setEditingUser] = useState(null);
    const { data: users = [], isLoading } = useQuery({
        queryKey: ['tenant-users', tenant.id],
        queryFn: () => tenantApi.getUsers(tenant.id),
    });
    const toggleMutation = useMutation({
        mutationFn: ({ userId, isActive }) => tenantApi.updateUser(tenant.id, userId, { isActive }),
        onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['tenant-users', tenant.id] }),
    });
    const roleMutation = useMutation({
        mutationFn: ({ userId, role }) => tenantApi.updateUser(tenant.id, userId, { role }),
        onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['tenant-users', tenant.id] }),
    });
    return (_jsxs(_Fragment, { children: [_jsx("div", { className: "fixed inset-0 z-50 flex items-center justify-center bg-black/50", onClick: onClose, children: _jsxs("div", { className: "bg-white rounded-2xl shadow-xl w-full max-w-3xl mx-4 p-6 max-h-[85vh] flex flex-col", onClick: (e) => e.stopPropagation(), children: [_jsxs("div", { className: "flex items-center justify-between mb-4 flex-shrink-0", children: [_jsxs("div", { children: [_jsxs("h2", { className: "text-lg font-semibold text-gray-900", children: ["Users \u2014 ", tenant.name] }), _jsxs("p", { className: "text-xs text-gray-500 mt-0.5", children: [users.length, " of ", tenant.maxUsers, " seats used"] })] }), _jsxs("div", { className: "flex items-center gap-2", children: [_jsxs("button", { onClick: () => setShowInvite(true), className: "inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-brand-600 rounded-lg hover:bg-brand-700", children: [_jsx("svg", { className: "w-3.5 h-3.5", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: _jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M12 4v16m8-8H4" }) }), "Invite"] }), _jsx("button", { onClick: onClose, className: "text-gray-400 hover:text-gray-600", children: _jsx("svg", { className: "w-5 h-5", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: _jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M6 18L18 6M6 6l12 12" }) }) })] })] }), _jsx("div", { className: "overflow-y-auto flex-1", children: isLoading ? (_jsx("div", { className: "flex justify-center py-12", children: _jsx("div", { className: "w-6 h-6 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" }) })) : users.length === 0 ? (_jsx("div", { className: "text-center py-12 text-sm text-gray-500", children: "No users. Invite the first one." })) : (_jsxs("table", { className: "w-full text-sm", children: [_jsx("thead", { className: "bg-gray-50 border-b border-gray-200 sticky top-0", children: _jsxs("tr", { children: [_jsx("th", { className: "text-left px-4 py-3 font-medium text-gray-500", children: "Name" }), _jsx("th", { className: "text-left px-4 py-3 font-medium text-gray-500", children: "Email" }), _jsx("th", { className: "text-left px-4 py-3 font-medium text-gray-500", children: "Role" }), _jsx("th", { className: "text-left px-4 py-3 font-medium text-gray-500", children: "Status" }), _jsx("th", { className: "text-left px-4 py-3 font-medium text-gray-500", children: "Last seen" }), _jsx("th", { className: "px-4 py-3" })] }) }), _jsx("tbody", { className: "divide-y divide-gray-100", children: users.map((user) => (_jsxs("tr", { className: "hover:bg-gray-50", children: [_jsx("td", { className: "px-4 py-3 font-medium text-gray-900", children: user.fullName ?? '—' }), _jsx("td", { className: "px-4 py-3 text-gray-600 text-xs", children: user.email }), _jsx("td", { className: "px-4 py-3", children: _jsxs("select", { value: user.role, onChange: (e) => roleMutation.mutate({ userId: user.id, role: e.target.value }), className: "text-xs border border-gray-200 rounded px-2 py-1 focus:outline-none focus:ring-1 focus:ring-brand-500 bg-white", children: [_jsx("option", { value: "user", children: "user" }), _jsx("option", { value: "admin", children: "admin" }), _jsx("option", { value: "owner", children: "owner" }), _jsx("option", { value: "superadmin", children: "superadmin" })] }) }), _jsx("td", { className: "px-4 py-3", children: _jsx(StatusBadge, { active: user.isActive }) }), _jsx("td", { className: "px-4 py-3 text-gray-500 text-xs", children: user.lastSeenAt ? new Date(user.lastSeenAt).toLocaleDateString() : 'Never' }), _jsx("td", { className: "px-4 py-3 text-right", children: _jsxs("div", { className: "flex items-center justify-end gap-1", children: [_jsx("button", { onClick: () => setEditingUser(user), className: "text-xs font-medium px-2.5 py-1 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50", children: "Edit" }), _jsx("button", { onClick: () => toggleMutation.mutate({ userId: user.id, isActive: !user.isActive }), className: `text-xs font-medium px-2.5 py-1 rounded-lg border transition-colors ${user.isActive ? 'border-red-200 text-red-600 hover:bg-red-50' : 'border-green-200 text-green-700 hover:bg-green-50'}`, children: user.isActive ? 'Deactivate' : 'Activate' })] }) })] }, user.id))) })] })) })] }) }), showInvite && _jsx(InviteUserModal, { tenantId: tenant.id, onClose: () => setShowInvite(false) }), editingUser && _jsx(EditUserModal, { user: editingUser, tenantId: tenant.id, onClose: () => setEditingUser(null) })] }));
}
// --- Tenant AI Keys Modal ---
function TenantAiKeysModal({ tenant, onClose }) {
    const queryClient = useQueryClient();
    const [openaiKey, setOpenaiKey] = useState('');
    const [geminiKey, setGeminiKey] = useState('');
    const [anthropicKey, setAnthropicKey] = useState('');
    const [showKeys, setShowKeys] = useState({});
    const [saved, setSaved] = useState(false);
    const [error, setError] = useState(null);
    const { data: keyStatus } = useQuery({
        queryKey: ['ai-key-status', tenant.id],
        queryFn: () => tenantApi.getAiKeyStatus(tenant.id),
    });
    const saveMutation = useMutation({
        mutationFn: () => tenantApi.setAiKeys(tenant.id, {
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
        onError: (err) => setError(err.message),
    });
    const toggleShow = (id) => setShowKeys((prev) => ({ ...prev, [id]: !prev[id] }));
    const fields = [
        { id: 'openai', label: 'OpenAI API Key', value: openaiKey, set: setOpenaiKey, placeholder: 'sk-...', isSet: keyStatus?.openai },
        { id: 'gemini', label: 'Google Gemini API Key', value: geminiKey, set: setGeminiKey, placeholder: 'AIza...', isSet: keyStatus?.gemini },
        { id: 'anthropic', label: 'Anthropic API Key', value: anthropicKey, set: setAnthropicKey, placeholder: 'sk-ant-...', isSet: keyStatus?.anthropic },
    ];
    return (_jsx("div", { className: "fixed inset-0 z-50 flex items-center justify-center bg-black/50", onClick: onClose, children: _jsxs("div", { className: "bg-white rounded-2xl shadow-xl max-w-lg w-full mx-4 p-6", onClick: (e) => e.stopPropagation(), children: [_jsxs("div", { className: "flex items-center justify-between mb-2", children: [_jsxs("div", { children: [_jsx("h2", { className: "text-lg font-semibold text-gray-900", children: "AI Provider Keys" }), _jsx("p", { className: "text-sm text-gray-500", children: tenant.name })] }), _jsx("button", { onClick: onClose, className: "text-gray-400 hover:text-gray-600", children: _jsx("svg", { className: "w-5 h-5", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: _jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M6 18L18 6M6 6l12 12" }) }) })] }), _jsx("p", { className: "text-xs text-gray-500 mb-5", children: "Keys are encrypted at rest. Leave blank to keep existing. Platform fallback keys apply when no tenant key is set." }), error && _jsx("div", { className: "mb-4 bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-sm text-red-700", children: error }), saved && _jsx("div", { className: "mb-4 bg-green-50 border border-green-200 rounded-lg px-3 py-2 text-sm text-green-700", children: "Keys saved successfully." }), _jsx("div", { className: "space-y-5", children: fields.map(({ id, label, value, set, placeholder, isSet }) => (_jsxs("div", { children: [_jsxs("div", { className: "flex items-center justify-between mb-1", children: [_jsx("label", { className: "text-sm font-medium text-gray-700", children: label }), isSet !== undefined && (_jsx("span", { className: `text-xs font-medium px-2 py-0.5 rounded-full ${isSet ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`, children: isSet ? 'Key set' : 'Not set' }))] }), _jsxs("div", { className: "relative", children: [_jsx("input", { type: showKeys[id] ? 'text' : 'password', value: value, onChange: (e) => set(e.target.value), placeholder: isSet ? '••••••••••••••••' : placeholder, className: "w-full px-3 py-2.5 pr-10 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 font-mono" }), _jsx("button", { type: "button", onClick: () => toggleShow(id), className: "absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600", children: showKeys[id] ? (_jsx("svg", { className: "w-4 h-4", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: _jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" }) })) : (_jsxs("svg", { className: "w-4 h-4", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: [_jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M15 12a3 3 0 11-6 0 3 3 0 016 0z" }), _jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" })] })) })] })] }, id))) }), _jsxs("div", { className: "flex gap-3 mt-6", children: [_jsx("button", { type: "button", onClick: onClose, className: "flex-1 px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50", children: "Cancel" }), _jsx("button", { onClick: () => saveMutation.mutate(), disabled: saveMutation.isPending, className: "flex-1 px-4 py-2 text-sm font-medium text-white bg-brand-600 rounded-lg hover:bg-brand-700 disabled:opacity-50", children: saveMutation.isPending ? 'Saving...' : 'Save Keys' })] })] }) }));
}
// --- Tenants Tab ---
function TenantsTab() {
    const [showNewModal, setShowNewModal] = useState(false);
    const [editingTenant, setEditingTenant] = useState(null);
    const [usersTenant, setUsersTenant] = useState(null);
    const [keysTenant, setKeysTenant] = useState(null);
    const { data: tenants = [], isLoading } = useQuery({
        queryKey: ['tenants'],
        queryFn: () => tenantApi.list(),
    });
    const activeTenants = tenants.filter((t) => t.isActive).length;
    return (_jsxs("div", { children: [_jsxs("div", { className: "flex items-center justify-between mb-6", children: [_jsxs("div", { className: "flex gap-6", children: [_jsxs("div", { className: "bg-gray-900 border border-gray-700 rounded-xl px-5 py-3", children: [_jsx("p", { className: "text-xs text-gray-400", children: "Total tenants" }), _jsx("p", { className: "text-2xl font-bold text-white", children: tenants.length })] }), _jsxs("div", { className: "bg-gray-900 border border-gray-700 rounded-xl px-5 py-3", children: [_jsx("p", { className: "text-xs text-gray-400", children: "Active" }), _jsx("p", { className: "text-2xl font-bold text-green-400", children: activeTenants })] }), _jsxs("div", { className: "bg-gray-900 border border-gray-700 rounded-xl px-5 py-3", children: [_jsx("p", { className: "text-xs text-gray-400", children: "Inactive" }), _jsx("p", { className: "text-2xl font-bold text-gray-500", children: tenants.length - activeTenants })] })] }), _jsxs("button", { onClick: () => setShowNewModal(true), className: "inline-flex items-center gap-2 px-4 py-2 bg-brand-600 text-white text-sm font-medium rounded-lg hover:bg-brand-700", children: [_jsx("svg", { className: "w-4 h-4", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: _jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M12 4v16m8-8H4" }) }), "New Tenant"] })] }), isLoading ? (_jsx("div", { className: "flex justify-center py-16", children: _jsx("div", { className: "w-6 h-6 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" }) })) : tenants.length === 0 ? (_jsx("div", { className: "text-center py-16 text-sm text-gray-500", children: "No tenants yet. Create the first one." })) : (_jsx("div", { className: "bg-gray-900 rounded-xl border border-gray-700 overflow-hidden", children: _jsxs("table", { className: "w-full text-sm", children: [_jsx("thead", { className: "bg-gray-800 border-b border-gray-700", children: _jsxs("tr", { children: [_jsx("th", { className: "text-left px-4 py-3 font-medium text-gray-400", children: "Name" }), _jsx("th", { className: "text-left px-4 py-3 font-medium text-gray-400", children: "Slug" }), _jsx("th", { className: "text-left px-4 py-3 font-medium text-gray-400", children: "Plan" }), _jsx("th", { className: "text-left px-4 py-3 font-medium text-gray-400", children: "Status" }), _jsx("th", { className: "text-left px-4 py-3 font-medium text-gray-400", children: "Provider" }), _jsx("th", { className: "text-left px-4 py-3 font-medium text-gray-400", children: "Users" }), _jsx("th", { className: "text-left px-4 py-3 font-medium text-gray-400", children: "Created" }), _jsx("th", { className: "px-4 py-3" })] }) }), _jsx("tbody", { className: "divide-y divide-gray-700/50", children: tenants.map((tenant) => (_jsxs("tr", { className: "hover:bg-gray-800/40", children: [_jsx("td", { className: "px-4 py-3 font-medium text-white", children: tenant.name }), _jsx("td", { className: "px-4 py-3 text-gray-400 font-mono text-xs", children: tenant.slug }), _jsx("td", { className: "px-4 py-3", children: _jsx(PlanBadge, { plan: tenant.plan }) }), _jsx("td", { className: "px-4 py-3", children: _jsx(StatusBadge, { active: tenant.isActive }) }), _jsx("td", { className: "px-4 py-3 text-gray-400 capitalize", children: tenant.aiProvider }), _jsxs("td", { className: "px-4 py-3 text-gray-400 text-xs", children: [Array.isArray(tenant.users)
                                                ? tenant.users[0]?.count ?? 0
                                                : '—', ' ', "/ ", tenant.maxUsers] }), _jsx("td", { className: "px-4 py-3 text-gray-400", children: new Date(tenant.createdAt).toLocaleDateString() }), _jsx("td", { className: "px-4 py-3 text-right", children: _jsxs("div", { className: "flex items-center justify-end gap-1", children: [_jsx("button", { onClick: () => setUsersTenant(tenant), className: "text-xs font-medium px-2.5 py-1 rounded-lg border border-gray-600 text-gray-300 hover:bg-gray-700", children: "Users" }), _jsx("button", { onClick: () => setKeysTenant(tenant), className: "text-xs font-medium px-2.5 py-1 rounded-lg border border-gray-600 text-gray-300 hover:bg-gray-700", children: "Keys" }), _jsx("button", { onClick: () => setEditingTenant(tenant), className: "text-xs font-medium px-2.5 py-1 rounded-lg border border-gray-600 text-gray-300 hover:bg-gray-700", children: "Edit" })] }) })] }, tenant.id))) })] }) })), showNewModal && _jsx(NewTenantModal, { onClose: () => setShowNewModal(false) }), editingTenant && _jsx(EditTenantModal, { tenant: editingTenant, onClose: () => setEditingTenant(null) }), usersTenant && _jsx(TenantUsersModal, { tenant: usersTenant, onClose: () => setUsersTenant(null) }), keysTenant && _jsx(TenantAiKeysModal, { tenant: keysTenant, onClose: () => setKeysTenant(null) })] }));
}
// --- Assign Orphaned User Modal ---
function AssignUserModal({ user, tenants, onClose, }) {
    const queryClient = useQueryClient();
    const [tenantId, setTenantId] = useState(tenants[0]?.id ?? '');
    const [role, setRole] = useState('user');
    const [error, setError] = useState(null);
    const mutation = useMutation({
        mutationFn: () => tenantApi.assignOrphanedUser(user.id, {
            tenantId,
            role,
            fullName: user.fullName ?? undefined,
        }),
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: ['admin-users'] });
            onClose();
        },
        onError: (err) => setError(err.message),
    });
    return (_jsx("div", { className: "fixed inset-0 z-[60] flex items-center justify-center bg-black/50", onClick: onClose, children: _jsxs("div", { className: "bg-white rounded-2xl shadow-xl max-w-md w-full mx-4 p-6", onClick: (e) => e.stopPropagation(), children: [_jsxs("div", { className: "flex items-center justify-between mb-4", children: [_jsxs("div", { children: [_jsx("h2", { className: "text-lg font-semibold text-gray-900", children: "Assign to Tenant" }), _jsx("p", { className: "text-sm text-gray-500", children: user.email })] }), _jsx("button", { onClick: onClose, className: "text-gray-400 hover:text-gray-600", children: _jsx("svg", { className: "w-5 h-5", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: _jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M6 18L18 6M6 6l12 12" }) }) })] }), error && _jsx("div", { className: "mb-4 bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-sm text-red-700", children: error }), _jsxs("div", { className: "space-y-4", children: [_jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-1", children: "Tenant" }), _jsx("select", { value: tenantId, onChange: (e) => setTenantId(e.target.value), className: "w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 bg-white", children: tenants.map((t) => _jsx("option", { value: t.id, children: t.name }, t.id)) })] }), _jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-1", children: "Role" }), _jsxs("select", { value: role, onChange: (e) => setRole(e.target.value), className: "w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 bg-white", children: [_jsx("option", { value: "user", children: "User" }), _jsx("option", { value: "admin", children: "Admin" }), _jsx("option", { value: "owner", children: "Owner" }), _jsx("option", { value: "superadmin", children: "Super Admin" })] })] })] }), _jsxs("div", { className: "flex gap-3 mt-6", children: [_jsx("button", { type: "button", onClick: onClose, className: "flex-1 px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50", children: "Cancel" }), _jsx("button", { onClick: () => mutation.mutate(), disabled: mutation.isPending || !tenantId, className: "flex-1 px-4 py-2 text-sm font-medium text-white bg-brand-600 rounded-lg hover:bg-brand-700 disabled:opacity-50", children: mutation.isPending ? 'Assigning...' : 'Assign' })] })] }) }));
}
// --- Invite User (Global, with tenant selector) Modal ---
function InviteUserGlobalModal({ tenants, onClose }) {
    const queryClient = useQueryClient();
    const [tenantId, setTenantId] = useState(tenants[0]?.id ?? '');
    const [email, setEmail] = useState('');
    const [fullName, setFullName] = useState('');
    const [role, setRole] = useState('user');
    const [error, setError] = useState(null);
    const mutation = useMutation({
        mutationFn: () => tenantApi.inviteUser(tenantId, { email, fullName, role }),
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: ['admin-users'] });
            onClose();
        },
        onError: (err) => setError(err.message),
    });
    return (_jsx("div", { className: "fixed inset-0 z-50 flex items-center justify-center bg-black/50", onClick: onClose, children: _jsxs("div", { className: "bg-white rounded-2xl shadow-xl max-w-md w-full mx-4 p-6", onClick: (e) => e.stopPropagation(), children: [_jsxs("div", { className: "flex items-center justify-between mb-6", children: [_jsx("h2", { className: "text-lg font-semibold text-gray-900", children: "Invite User" }), _jsx("button", { onClick: onClose, className: "text-gray-400 hover:text-gray-600", children: _jsx("svg", { className: "w-5 h-5", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: _jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M6 18L18 6M6 6l12 12" }) }) })] }), error && _jsx("div", { className: "mb-4 bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-sm text-red-700", children: error }), _jsxs("form", { onSubmit: (e) => { e.preventDefault(); setError(null); mutation.mutate(); }, className: "space-y-4", children: [_jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-1", children: "Tenant" }), _jsx("select", { required: true, value: tenantId, onChange: (e) => setTenantId(e.target.value), className: "w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 bg-white", children: tenants.map((t) => _jsx("option", { value: t.id, children: t.name }, t.id)) })] }), _jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-1", children: "Full name" }), _jsx("input", { type: "text", required: true, value: fullName, onChange: (e) => setFullName(e.target.value), placeholder: "Jane Smith", className: "w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500" })] }), _jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-1", children: "Email" }), _jsx("input", { type: "email", required: true, value: email, onChange: (e) => setEmail(e.target.value), placeholder: "jane@company.com", className: "w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500" })] }), _jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-1", children: "Role" }), _jsxs("select", { value: role, onChange: (e) => setRole(e.target.value), className: "w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500", children: [_jsx("option", { value: "user", children: "User" }), _jsx("option", { value: "admin", children: "Admin" }), _jsx("option", { value: "owner", children: "Owner" }), _jsx("option", { value: "superadmin", children: "Super Admin" })] })] }), _jsxs("div", { className: "flex gap-3 pt-2", children: [_jsx("button", { type: "button", onClick: onClose, className: "flex-1 px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50", children: "Cancel" }), _jsx("button", { type: "submit", disabled: mutation.isPending || !tenantId, className: "flex-1 px-4 py-2 text-sm font-medium text-white bg-brand-600 rounded-lg hover:bg-brand-700 disabled:opacity-50", children: mutation.isPending ? 'Inviting...' : 'Send Invite' })] })] })] }) }));
}
function UsersTab({ tenants }) {
    const queryClient = useQueryClient();
    const [search, setSearch] = useState('');
    const [tenantFilter, setTenantFilter] = useState('');
    const [roleFilter, setRoleFilter] = useState('');
    const [assigningUser, setAssigningUser] = useState(null);
    const [editingUser, setEditingUser] = useState(null);
    const [showInviteModal, setShowInviteModal] = useState(false);
    const { data: allUsers = [], isLoading } = useQuery({
        queryKey: ['admin-users'],
        queryFn: () => tenantApi.listAllUsers(),
    });
    const filtered = useMemo(() => {
        return allUsers.filter((u) => {
            if (tenantFilter && u.tenantId !== tenantFilter)
                return false;
            if (roleFilter && u.role !== roleFilter)
                return false;
            if (search) {
                const q = search.toLowerCase();
                return (u.email.toLowerCase().includes(q) ||
                    (u.fullName ?? '').toLowerCase().includes(q) ||
                    (u.tenantName ?? '').toLowerCase().includes(q));
            }
            return true;
        });
    }, [allUsers, search, tenantFilter, roleFilter]);
    const toggleMutation = useMutation({
        mutationFn: ({ tenantId, userId, isActive }) => tenantApi.updateUser(tenantId, userId, { isActive }),
        onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['admin-users'] }),
    });
    const roleMutation = useMutation({
        mutationFn: ({ tenantId, userId, role }) => tenantApi.updateUser(tenantId, userId, { role }),
        onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['admin-users'] }),
    });
    return (_jsxs("div", { children: [_jsxs("div", { className: "flex items-center gap-3 mb-5", children: [_jsxs("div", { className: "relative flex-1 max-w-xs", children: [_jsx("svg", { className: "absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: _jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" }) }), _jsx("input", { type: "text", value: search, onChange: (e) => setSearch(e.target.value), placeholder: "Search by name or email...", className: "w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500" })] }), _jsxs("select", { value: tenantFilter, onChange: (e) => setTenantFilter(e.target.value), className: "px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 bg-white", children: [_jsx("option", { value: "", children: "All tenants" }), tenants.map((t) => _jsx("option", { value: t.id, children: t.name }, t.id))] }), _jsxs("select", { value: roleFilter, onChange: (e) => setRoleFilter(e.target.value), className: "px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 bg-white", children: [_jsx("option", { value: "", children: "All roles" }), _jsx("option", { value: "superadmin", children: "Super Admin" }), _jsx("option", { value: "owner", children: "Owner" }), _jsx("option", { value: "admin", children: "Admin" }), _jsx("option", { value: "user", children: "User" })] }), _jsxs("span", { className: "text-sm text-gray-400 whitespace-nowrap", children: [filtered.length, " user", filtered.length !== 1 ? 's' : ''] }), _jsxs("button", { onClick: () => setShowInviteModal(true), disabled: tenants.length === 0, className: "inline-flex items-center gap-2 px-4 py-2 bg-brand-600 text-white text-sm font-medium rounded-lg hover:bg-brand-700 disabled:opacity-50 whitespace-nowrap ml-auto", children: [_jsx("svg", { className: "w-4 h-4", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: _jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M12 4v16m8-8H4" }) }), "Invite User"] })] }), isLoading ? (_jsx("div", { className: "flex justify-center py-16", children: _jsx("div", { className: "w-6 h-6 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" }) })) : filtered.length === 0 ? (_jsx("div", { className: "text-center py-16 text-sm text-gray-500", children: "No users match your filters." })) : (_jsx("div", { className: "bg-gray-900 rounded-xl border border-gray-700 overflow-hidden", children: _jsxs("table", { className: "w-full text-sm", children: [_jsx("thead", { className: "bg-gray-800 border-b border-gray-700", children: _jsxs("tr", { children: [_jsx("th", { className: "text-left px-4 py-3 font-medium text-gray-400", children: "Name" }), _jsx("th", { className: "text-left px-4 py-3 font-medium text-gray-400", children: "Email" }), _jsx("th", { className: "text-left px-4 py-3 font-medium text-gray-400", children: "Tenant" }), _jsx("th", { className: "text-left px-4 py-3 font-medium text-gray-400", children: "Role" }), _jsx("th", { className: "text-left px-4 py-3 font-medium text-gray-400", children: "Status" }), _jsx("th", { className: "text-left px-4 py-3 font-medium text-gray-400", children: "Last seen" }), _jsx("th", { className: "px-4 py-3" })] }) }), _jsx("tbody", { className: "divide-y divide-gray-700/50", children: filtered.map((user) => (_jsxs("tr", { className: `hover:bg-gray-800/40 ${user.isOrphaned ? 'opacity-60' : ''}`, children: [_jsx("td", { className: "px-4 py-3 font-medium text-white", children: user.fullName ?? '—' }), _jsx("td", { className: "px-4 py-3 text-gray-300 text-xs", children: user.email }), _jsx("td", { className: "px-4 py-3", children: user.isOrphaned ? (_jsx("span", { className: "text-xs text-amber-600 font-medium bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200", children: "No tenant" })) : (_jsxs("div", { className: "flex items-center gap-1.5", children: [_jsx("span", { className: "text-gray-200 text-xs", children: user.tenantName ?? '—' }), user.tenantPlan && _jsx(PlanBadge, { plan: user.tenantPlan })] })) }), _jsx("td", { className: "px-4 py-3", children: user.isOrphaned ? (_jsx("span", { className: "text-xs text-gray-400", children: "\u2014" })) : (_jsxs("select", { value: user.role, onChange: (e) => user.tenantId && roleMutation.mutate({ tenantId: user.tenantId, userId: user.id, role: e.target.value }), className: "text-xs border border-gray-200 rounded px-2 py-1 focus:outline-none focus:ring-1 focus:ring-brand-500 bg-white", children: [_jsx("option", { value: "user", children: "user" }), _jsx("option", { value: "admin", children: "admin" }), _jsx("option", { value: "owner", children: "owner" }), _jsx("option", { value: "superadmin", children: "superadmin" })] })) }), _jsx("td", { className: "px-4 py-3", children: user.isOrphaned
                                            ? _jsx("span", { className: "inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-700", children: "Auth only" })
                                            : _jsx(StatusBadge, { active: user.isActive }) }), _jsx("td", { className: "px-4 py-3 text-gray-400 text-xs", children: user.lastSeenAt ? new Date(user.lastSeenAt).toLocaleDateString() : 'Never' }), _jsx("td", { className: "px-4 py-3 text-right", children: _jsx("div", { className: "flex items-center justify-end gap-1", children: user.isOrphaned ? (_jsx("button", { onClick: () => setAssigningUser(user), className: "text-xs font-medium px-2.5 py-1 rounded-lg border border-brand-500 text-brand-400 hover:bg-brand-900/30 transition-colors", children: "Assign" })) : user.tenantId ? (_jsxs(_Fragment, { children: [_jsx("button", { onClick: () => setEditingUser(user), className: "text-xs font-medium px-2.5 py-1 rounded-lg border border-gray-600 text-gray-300 hover:bg-gray-700", children: "Edit" }), _jsx("button", { onClick: () => toggleMutation.mutate({ tenantId: user.tenantId, userId: user.id, isActive: !user.isActive }), className: `text-xs font-medium px-2.5 py-1 rounded-lg border transition-colors ${user.isActive ? 'border-red-400 text-red-400 hover:bg-red-900/30' : 'border-green-400 text-green-400 hover:bg-green-900/30'}`, children: user.isActive ? 'Deactivate' : 'Activate' })] })) : null }) })] }, user.id))) })] }) })), assigningUser && (_jsx(AssignUserModal, { user: assigningUser, tenants: tenants, onClose: () => setAssigningUser(null) })), editingUser && editingUser.tenantId && (_jsx(EditUserModal, { user: editingUser, tenantId: editingUser.tenantId, onClose: () => setEditingUser(null) })), showInviteModal && (_jsx(InviteUserGlobalModal, { tenants: tenants, onClose: () => setShowInviteModal(false) }))] }));
}
function UsageTab() {
    const { data: rawUsage = [], isLoading } = useQuery({
        queryKey: ['admin-usage'],
        queryFn: () => usageApi.getAdminUsage(),
    });
    const summaries = useMemo(() => {
        const map = new Map();
        for (const row of rawUsage) {
            const existing = map.get(row.tenant_id);
            if (existing) {
                existing.emails += row.emails_generated ?? 0;
                existing.researches += row.signals_researched ?? 0;
                existing.calls += row.calls_completed ?? 0;
                existing.tokensIn += row.tokens_in ?? 0;
                existing.tokensOut += row.tokens_out ?? 0;
                existing.activeUsers = Math.max(existing.activeUsers, row.active_users ?? 0);
            }
            else {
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
    const totals = useMemo(() => summaries.reduce((acc, s) => ({
        emails: acc.emails + s.emails,
        researches: acc.researches + s.researches,
        calls: acc.calls + s.calls,
        tokens: acc.tokens + s.tokensIn + s.tokensOut,
    }), { emails: 0, researches: 0, calls: 0, tokens: 0 }), [summaries]);
    return (_jsxs("div", { children: [_jsx("div", { className: "flex gap-4 mb-6", children: [
                    { label: 'Emails generated', value: totals.emails },
                    { label: 'Researches', value: totals.researches },
                    { label: 'Calls completed', value: totals.calls },
                    { label: 'Total tokens', value: totals.tokens.toLocaleString() },
                ].map(({ label, value }) => (_jsxs("div", { className: "bg-gray-900 border border-gray-700 rounded-xl px-5 py-3 flex-1", children: [_jsxs("p", { className: "text-xs text-gray-400", children: [label, " (30d)"] }), _jsx("p", { className: "text-2xl font-bold text-white", children: value })] }, label))) }), isLoading ? (_jsx("div", { className: "flex justify-center py-16", children: _jsx("div", { className: "w-6 h-6 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" }) })) : summaries.length === 0 ? (_jsx("div", { className: "text-center py-16 text-sm text-gray-500", children: "No usage data in the last 30 days." })) : (_jsx("div", { className: "bg-gray-900 rounded-xl border border-gray-700 overflow-hidden", children: _jsxs("table", { className: "w-full text-sm", children: [_jsx("thead", { className: "bg-gray-800 border-b border-gray-700", children: _jsxs("tr", { children: [_jsx("th", { className: "text-left px-4 py-3 font-medium text-gray-400", children: "Tenant" }), _jsx("th", { className: "text-left px-4 py-3 font-medium text-gray-400", children: "Plan" }), _jsx("th", { className: "text-right px-4 py-3 font-medium text-gray-400", children: "Emails" }), _jsx("th", { className: "text-right px-4 py-3 font-medium text-gray-400", children: "Researches" }), _jsx("th", { className: "text-right px-4 py-3 font-medium text-gray-400", children: "Calls" }), _jsx("th", { className: "text-right px-4 py-3 font-medium text-gray-400", children: "Tokens (in+out)" }), _jsx("th", { className: "text-right px-4 py-3 font-medium text-gray-400", children: "Peak active users" })] }) }), _jsx("tbody", { className: "divide-y divide-gray-700/50", children: summaries.map((s) => (_jsxs("tr", { className: "hover:bg-gray-800/40", children: [_jsx("td", { className: "px-4 py-3 font-medium text-white", children: s.tenantName }), _jsx("td", { className: "px-4 py-3", children: _jsx(PlanBadge, { plan: s.tenantPlan }) }), _jsx("td", { className: "px-4 py-3 text-right text-gray-300", children: s.emails }), _jsx("td", { className: "px-4 py-3 text-right text-gray-300", children: s.researches }), _jsx("td", { className: "px-4 py-3 text-right text-gray-300", children: s.calls }), _jsx("td", { className: "px-4 py-3 text-right text-gray-300", children: (s.tokensIn + s.tokensOut).toLocaleString() }), _jsx("td", { className: "px-4 py-3 text-right text-gray-300", children: s.activeUsers })] }, s.tenantId))) })] }) }))] }));
}
// --- Main SuperAdminPage ---
export function SuperAdminPage() {
    const [activeTab, setActiveTab] = useState('tenants');
    const { data: tenants = [] } = useQuery({
        queryKey: ['tenants'],
        queryFn: () => tenantApi.list(),
    });
    const tabs = [
        { id: 'tenants', label: 'Tenants' },
        { id: 'users', label: 'Users' },
        { id: 'usage', label: 'Usage' },
    ];
    return (_jsxs("div", { className: "max-w-7xl mx-auto px-4 py-8", children: [_jsxs("div", { className: "mb-6", children: [_jsx("h1", { className: "text-2xl font-bold text-white", children: "Super Admin" }), _jsx("p", { className: "text-sm text-gray-400 mt-1", children: "Platform administration" })] }), _jsx("div", { className: "border-b border-gray-700 mb-6", children: _jsx("nav", { className: "flex gap-6", children: tabs.map((t) => (_jsx("button", { onClick: () => setActiveTab(t.id), className: `pb-3 text-sm font-medium border-b-2 transition-colors ${activeTab === t.id ? 'border-brand-600 text-brand-600' : 'border-transparent text-gray-400 hover:text-white'}`, children: t.label }, t.id))) }) }), activeTab === 'tenants' && _jsx(TenantsTab, {}), activeTab === 'users' && _jsx(UsersTab, { tenants: tenants }), activeTab === 'usage' && _jsx(UsageTab, {})] }));
}
