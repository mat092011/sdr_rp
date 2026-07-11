import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { tenantApi } from '../../api/gateway';
import { useTenant } from '../../contexts/TenantContext';
import { qk } from '../../api/queryKeys';
import { ADMIN_LIVE_QUERY } from '../../api/queryDefaults';
import { assignableRoles, canEditUser } from '../../lib/roles';
import { InviteModal } from './components/InviteModal';
import { RoleBadge } from './components/RoleBadge';
import { TrainPromptsTab } from './components/TrainPromptsTab';
export function TenantAdminPage() {
    const { tenant, role, refresh: refreshTenant } = useTenant();
    const queryClient = useQueryClient();
    const { t } = useTranslation();
    const [activeTab, setActiveTab] = useState('users');
    const [showInviteModal, setShowInviteModal] = useState(false);
    const [aboutOrgValue, setAboutOrgValue] = useState('');
    const [aboutOrgEditing, setAboutOrgEditing] = useState(false);
    const [aboutOrgError, setAboutOrgError] = useState(null);
    const [aboutOrgSaved, setAboutOrgSaved] = useState(false);
    const [openaiKey, setOpenaiKey] = useState('');
    const [geminiKey, setGeminiKey] = useState('');
    const [anthropicKey, setAnthropicKey] = useState('');
    const [showKeys, setShowKeys] = useState({});
    const [keysSaved, setKeysSaved] = useState(false);
    const [keysError, setKeysError] = useState(null);
    const tenantId = tenant?.id ?? '';
    const { data: users = [], isLoading: usersLoading } = useQuery({
        queryKey: qk.tenantUsers(tenantId),
        queryFn: () => tenantApi.getUsers(tenantId),
        enabled: !!tenantId,
        ...ADMIN_LIVE_QUERY,
    });
    const toggleUserMutation = useMutation({
        mutationFn: ({ userId, isActive }) => tenantApi.updateUser(tenantId, userId, { isActive }),
        onSuccess: () => void queryClient.invalidateQueries({ queryKey: qk.tenantUsers(tenantId) }),
    });
    const roleMutation = useMutation({
        mutationFn: ({ userId, newRole }) => tenantApi.updateUser(tenantId, userId, { role: newRole }),
        onSuccess: () => void queryClient.invalidateQueries({ queryKey: qk.tenantUsers(tenantId) }),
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
        }
        catch (err) {
            setAboutOrgError(err instanceof Error ? err.message : t('profile.saveFailed'));
        }
    };
    const saveKeysMutation = useMutation({
        mutationFn: () => tenantApi.setAiKeys(tenantId, {
            openaiKey: openaiKey || undefined,
            geminiKey: geminiKey || undefined,
            anthropicKey: anthropicKey || undefined,
        }),
        onSuccess: () => {
            setKeysSaved(true);
            setKeysError(null);
            setTimeout(() => setKeysSaved(false), 3000);
        },
        onError: (err) => setKeysError(err.message),
    });
    const roleOptions = assignableRoles(role);
    const tabs = [
        { id: 'users', label: t('admin.tabs.users') },
        { id: 'organisation', label: t('admin.tabs.organisation') },
        { id: 'ai-settings', label: t('admin.tabs.aiSettings') },
        { id: 'train-prompts', label: t('admin.tabs.trainPrompts') },
    ];
    return (_jsxs("div", { className: "max-w-5xl mx-auto px-4 py-8", children: [_jsxs("div", { className: "mb-6", children: [_jsx("h1", { className: "text-2xl font-bold text-white", children: t('admin.workspaceAdmin') }), _jsx("p", { className: "text-sm text-gray-400 mt-1", children: tenant?.name })] }), _jsx("div", { className: "border-b border-gray-700 mb-6", children: _jsx("nav", { className: "flex gap-6", children: tabs.map((t) => (_jsx("button", { onClick: () => setActiveTab(t.id), className: `pb-3 text-sm font-medium border-b-2 transition-colors ${activeTab === t.id ? 'border-brand-600 text-brand-600' : 'border-transparent text-gray-400 hover:text-white'}`, children: t.label }, t.id))) }) }), activeTab === 'users' && (_jsxs("div", { children: [_jsxs("div", { className: "flex items-center justify-between mb-4", children: [_jsx("p", { className: "text-sm text-gray-400", children: t('admin.users.seatsUsed', { used: users.length, max: tenant?.maxUsers ?? '?' }) }), _jsxs("button", { onClick: () => setShowInviteModal(true), className: "inline-flex items-center gap-2 px-4 py-2 bg-brand-600 text-white text-sm font-medium rounded-lg hover:bg-brand-700", children: [_jsx("svg", { className: "w-4 h-4", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: _jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M12 4v16m8-8H4" }) }), t('admin.users.inviteUser')] })] }), usersLoading ? (_jsx("div", { className: "flex justify-center py-12", children: _jsx("div", { className: "w-6 h-6 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" }) })) : users.length === 0 ? (_jsx("div", { className: "text-center py-12 text-sm text-gray-500", children: t('admin.users.noUsers') })) : (_jsx("div", { className: "bg-gray-900 rounded-xl border border-gray-700 overflow-hidden", children: _jsxs("table", { className: "w-full text-sm", children: [_jsx("thead", { className: "bg-gray-800 border-b border-gray-700", children: _jsxs("tr", { children: [_jsx("th", { className: "text-left px-4 py-3 font-medium text-gray-400", children: t('admin.users.colName') }), _jsx("th", { className: "text-left px-4 py-3 font-medium text-gray-400", children: t('admin.users.colEmail') }), _jsx("th", { className: "text-left px-4 py-3 font-medium text-gray-400", children: t('admin.users.colRole') }), _jsx("th", { className: "text-left px-4 py-3 font-medium text-gray-400", children: t('admin.users.colStatus') }), _jsx("th", { className: "text-left px-4 py-3 font-medium text-gray-400", children: t('admin.users.colLastSeen') }), _jsx("th", { className: "px-4 py-3" })] }) }), _jsx("tbody", { className: "divide-y divide-gray-700/50", children: users.map((user) => {
                                        const editable = canEditUser(role, user.role);
                                        return (_jsxs("tr", { className: `hover:bg-gray-800/40 ${!editable ? 'opacity-60' : ''}`, children: [_jsx("td", { className: "px-4 py-3 font-medium text-white", children: user.fullName ?? '—' }), _jsx("td", { className: "px-4 py-3 text-gray-300 text-xs", children: user.email }), _jsx("td", { className: "px-4 py-3", children: editable && roleOptions.length > 0 ? (_jsx("select", { value: user.role, onChange: (e) => roleMutation.mutate({ userId: user.id, newRole: e.target.value }), className: "text-xs border border-gray-200 rounded px-2 py-1 focus:outline-none focus:ring-1 focus:ring-brand-500 bg-white", children: roleOptions.map(r => (_jsx("option", { value: r, children: r }, r))) })) : (_jsx(RoleBadge, { role: user.role })) }), _jsx("td", { className: "px-4 py-3", children: _jsx("span", { className: `inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${user.isActive ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-600'}`, children: user.isActive ? t('common.active') : t('common.inactive') }) }), _jsx("td", { className: "px-4 py-3 text-gray-400 text-xs", children: user.lastSeenAt ? new Date(user.lastSeenAt).toLocaleDateString() : t('admin.users.never') }), _jsx("td", { className: "px-4 py-3 text-right", children: editable ? (_jsx("button", { onClick: () => toggleUserMutation.mutate({ userId: user.id, isActive: !user.isActive }), className: `text-xs font-medium px-3 py-1 rounded-lg border transition-colors ${user.isActive ? 'border-red-400 text-red-400 hover:bg-red-900/30' : 'border-green-400 text-green-400 hover:bg-green-900/30'}`, children: user.isActive ? t('admin.users.deactivate') : t('admin.users.activate') })) : (_jsx("span", { className: "text-xs text-gray-500 italic", children: t('admin.users.protected') })) })] }, user.id));
                                    }) })] }) }))] })), activeTab === 'organisation' && (_jsxs("div", { className: "max-w-lg", children: [_jsx("p", { className: "text-sm text-gray-400 mb-4", children: t('admin.org.description') }), aboutOrgError && _jsx("div", { className: "mb-4 bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-sm text-red-700", children: aboutOrgError }), aboutOrgSaved && _jsx("div", { className: "mb-4 bg-green-50 border border-green-200 rounded-lg px-3 py-2 text-sm text-green-700", children: t('admin.org.savedSuccess') }), aboutOrgEditing ? (_jsxs("div", { className: "space-y-3", children: [_jsx("textarea", { autoFocus: true, rows: 8, value: aboutOrgValue, onChange: e => setAboutOrgValue(e.target.value), placeholder: t('admin.org.orgPlaceholder'), className: "w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 resize-none" }), _jsxs("div", { className: "flex gap-3", children: [_jsx("button", { onClick: saveAboutOrg, className: "px-4 py-2 bg-brand-600 text-white text-sm font-medium rounded-lg hover:bg-brand-700", children: t('common.save') }), _jsx("button", { onClick: () => { setAboutOrgEditing(false); setAboutOrgError(null); }, className: "px-4 py-2 text-gray-600 text-sm font-medium rounded-lg hover:bg-gray-100", children: t('common.cancel') })] })] })) : (_jsxs("div", { className: "space-y-3", children: [_jsx("div", { className: "bg-gray-800 border border-gray-700 rounded-lg px-4 py-3 min-h-[100px]", children: tenant?.about
                                    ? _jsx("p", { className: "text-sm text-gray-100 whitespace-pre-wrap", children: tenant.about })
                                    : _jsx("p", { className: "text-sm text-gray-500 italic", children: t('admin.org.noOrgDesc') }) }), _jsx("button", { onClick: () => { setAboutOrgEditing(true); setAboutOrgValue(tenant?.about ?? ''); }, className: "px-4 py-2 bg-brand-600 text-white text-sm font-medium rounded-lg hover:bg-brand-700", children: tenant?.about ? t('common.edit') : t('admin.org.addDescription') })] }))] })), activeTab === 'ai-settings' && (_jsxs("div", { className: "max-w-lg", children: [_jsx("p", { className: "text-sm text-gray-400 mb-6", children: t('admin.keys.description') }), keysError && _jsx("div", { className: "mb-4 bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-sm text-red-700", children: keysError }), keysSaved && _jsx("div", { className: "mb-4 bg-green-50 border border-green-200 rounded-lg px-3 py-2 text-sm text-green-700", children: t('admin.keys.saved') }), _jsx("div", { className: "space-y-5", children: [
                            { id: 'openai', label: t('admin.keys.openai'), value: openaiKey, set: setOpenaiKey, placeholder: 'sk-...' },
                            { id: 'gemini', label: t('admin.keys.gemini'), value: geminiKey, set: setGeminiKey, placeholder: 'AIza...' },
                            { id: 'anthropic', label: t('admin.keys.anthropic'), value: anthropicKey, set: setAnthropicKey, placeholder: 'sk-ant-...' },
                        ].map(({ id, label, value, set, placeholder }) => (_jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-1", children: label }), _jsxs("div", { className: "relative", children: [_jsx("input", { type: showKeys[id] ? 'text' : 'password', value: value, onChange: (e) => set(e.target.value), placeholder: placeholder, className: "w-full px-3 py-2.5 pr-10 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 font-mono" }), _jsx("button", { type: "button", onClick: () => setShowKeys(p => ({ ...p, [id]: !p[id] })), className: "absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600", children: showKeys[id] ? (_jsx("svg", { className: "w-4 h-4", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: _jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" }) })) : (_jsxs("svg", { className: "w-4 h-4", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: [_jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M15 12a3 3 0 11-6 0 3 3 0 016 0z" }), _jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" })] })) })] })] }, id))) }), _jsx("button", { onClick: () => saveKeysMutation.mutate(), disabled: saveKeysMutation.isPending, className: "mt-6 px-6 py-2.5 bg-brand-600 text-white text-sm font-medium rounded-lg hover:bg-brand-700 disabled:opacity-50", children: saveKeysMutation.isPending ? t('admin.keys.saving') : t('admin.keys.saveKeys') })] })), activeTab === 'train-prompts' && tenantId && (_jsx(TrainPromptsTab, { tenantId: tenantId })), showInviteModal && tenantId && (_jsx(InviteModal, { tenantId: tenantId, callerRole: role, onClose: () => setShowInviteModal(false) }))] }));
}
