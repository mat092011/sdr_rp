import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { tenantApi, trainPromptsApi } from '../../api/gateway';
import { useTenant } from '../../contexts/TenantContext';
import { assignableRoles, canEditUser } from '../../lib/roles';
function InviteModal({ tenantId, callerRole, onClose, }) {
    const queryClient = useQueryClient();
    const [email, setEmail] = useState('');
    const [fullName, setFullName] = useState('');
    const [role, setRole] = useState('user');
    const [error, setError] = useState(null);
    const roles = assignableRoles(callerRole);
    const inviteMutation = useMutation({
        mutationFn: () => tenantApi.inviteUser(tenantId, { email, fullName, role }),
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: ['tenant-users', tenantId] });
            onClose();
        },
        onError: (err) => setError(err.message),
    });
    return (_jsx("div", { className: "fixed inset-0 z-50 flex items-center justify-center bg-black/50", onClick: onClose, children: _jsxs("div", { className: "bg-white rounded-2xl shadow-xl max-w-md w-full mx-4 p-6", onClick: (e) => e.stopPropagation(), children: [_jsxs("div", { className: "flex items-center justify-between mb-6", children: [_jsx("h2", { className: "text-lg font-semibold text-gray-900", children: "Invite User" }), _jsx("button", { onClick: onClose, className: "text-gray-400 hover:text-gray-600", children: _jsx("svg", { className: "w-5 h-5", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: _jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M6 18L18 6M6 6l12 12" }) }) })] }), error && _jsx("div", { className: "mb-4 bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-sm text-red-700", children: error }), _jsxs("form", { onSubmit: (e) => { e.preventDefault(); setError(null); inviteMutation.mutate(); }, className: "space-y-4", children: [_jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-1", children: "Full name" }), _jsx("input", { type: "text", required: true, value: fullName, onChange: (e) => setFullName(e.target.value), placeholder: "Jane Smith", className: "w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500" })] }), _jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-1", children: "Email" }), _jsx("input", { type: "email", required: true, value: email, onChange: (e) => setEmail(e.target.value), placeholder: "jane@company.com", className: "w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500" })] }), _jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-1", children: "Role" }), _jsx("select", { value: role, onChange: (e) => setRole(e.target.value), className: "w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500", children: roles.map(r => _jsx("option", { value: r, children: r.charAt(0).toUpperCase() + r.slice(1) }, r)) })] }), _jsxs("div", { className: "flex gap-3 pt-2", children: [_jsx("button", { type: "button", onClick: onClose, className: "flex-1 px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50", children: "Cancel" }), _jsx("button", { type: "submit", disabled: inviteMutation.isPending, className: "flex-1 px-4 py-2 text-sm font-medium text-white bg-brand-600 rounded-lg hover:bg-brand-700 disabled:opacity-50", children: inviteMutation.isPending ? 'Inviting...' : 'Send Invite' })] })] })] }) }));
}
function RoleBadge({ role }) {
    const colors = {
        superadmin: 'bg-red-100 text-red-700',
        owner: 'bg-purple-100 text-purple-700',
        admin: 'bg-blue-100 text-blue-700',
        user: 'bg-gray-100 text-gray-600',
    };
    return (_jsx("span", { className: `inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${colors[role] ?? 'bg-gray-100 text-gray-600'}`, children: role }));
}
export function TenantAdminPage() {
    const { tenant, role, refresh: refreshTenant } = useTenant();
    const queryClient = useQueryClient();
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
        queryKey: ['tenant-users', tenantId],
        queryFn: () => tenantApi.getUsers(tenantId),
        enabled: !!tenantId,
    });
    const toggleUserMutation = useMutation({
        mutationFn: ({ userId, isActive }) => tenantApi.updateUser(tenantId, userId, { isActive }),
        onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['tenant-users', tenantId] }),
    });
    const roleMutation = useMutation({
        mutationFn: ({ userId, newRole }) => tenantApi.updateUser(tenantId, userId, { role: newRole }),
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
        }
        catch (err) {
            setAboutOrgError(err instanceof Error ? err.message : 'Failed to save.');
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
        { id: 'users', label: 'Users' },
        { id: 'organisation', label: 'Organisation' },
        { id: 'ai-settings', label: 'AI Settings' },
        { id: 'train-prompts', label: 'Train Prompts' },
    ];
    return (_jsxs("div", { className: "max-w-5xl mx-auto px-4 py-8", children: [_jsxs("div", { className: "mb-6", children: [_jsx("h1", { className: "text-2xl font-bold text-white", children: "Workspace Admin" }), _jsx("p", { className: "text-sm text-gray-400 mt-1", children: tenant?.name })] }), _jsx("div", { className: "border-b border-gray-700 mb-6", children: _jsx("nav", { className: "flex gap-6", children: tabs.map((t) => (_jsx("button", { onClick: () => setActiveTab(t.id), className: `pb-3 text-sm font-medium border-b-2 transition-colors ${activeTab === t.id ? 'border-brand-600 text-brand-600' : 'border-transparent text-gray-400 hover:text-white'}`, children: t.label }, t.id))) }) }), activeTab === 'users' && (_jsxs("div", { children: [_jsxs("div", { className: "flex items-center justify-between mb-4", children: [_jsxs("p", { className: "text-sm text-gray-400", children: [users.length, " of ", tenant?.maxUsers ?? '?', " seats used"] }), _jsxs("button", { onClick: () => setShowInviteModal(true), className: "inline-flex items-center gap-2 px-4 py-2 bg-brand-600 text-white text-sm font-medium rounded-lg hover:bg-brand-700", children: [_jsx("svg", { className: "w-4 h-4", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: _jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M12 4v16m8-8H4" }) }), "Invite User"] })] }), usersLoading ? (_jsx("div", { className: "flex justify-center py-12", children: _jsx("div", { className: "w-6 h-6 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" }) })) : users.length === 0 ? (_jsx("div", { className: "text-center py-12 text-sm text-gray-500", children: "No users yet. Invite your first team member." })) : (_jsx("div", { className: "bg-gray-900 rounded-xl border border-gray-700 overflow-hidden", children: _jsxs("table", { className: "w-full text-sm", children: [_jsx("thead", { className: "bg-gray-800 border-b border-gray-700", children: _jsxs("tr", { children: [_jsx("th", { className: "text-left px-4 py-3 font-medium text-gray-400", children: "Name" }), _jsx("th", { className: "text-left px-4 py-3 font-medium text-gray-400", children: "Email" }), _jsx("th", { className: "text-left px-4 py-3 font-medium text-gray-400", children: "Role" }), _jsx("th", { className: "text-left px-4 py-3 font-medium text-gray-400", children: "Status" }), _jsx("th", { className: "text-left px-4 py-3 font-medium text-gray-400", children: "Last seen" }), _jsx("th", { className: "px-4 py-3" })] }) }), _jsx("tbody", { className: "divide-y divide-gray-700/50", children: users.map((user) => {
                                        const editable = canEditUser(role, user.role);
                                        return (_jsxs("tr", { className: `hover:bg-gray-800/40 ${!editable ? 'opacity-60' : ''}`, children: [_jsx("td", { className: "px-4 py-3 font-medium text-white", children: user.fullName ?? '—' }), _jsx("td", { className: "px-4 py-3 text-gray-300 text-xs", children: user.email }), _jsx("td", { className: "px-4 py-3", children: editable && roleOptions.length > 0 ? (_jsx("select", { value: user.role, onChange: (e) => roleMutation.mutate({ userId: user.id, newRole: e.target.value }), className: "text-xs border border-gray-200 rounded px-2 py-1 focus:outline-none focus:ring-1 focus:ring-brand-500 bg-white", children: roleOptions.map(r => (_jsx("option", { value: r, children: r }, r))) })) : (_jsx(RoleBadge, { role: user.role })) }), _jsx("td", { className: "px-4 py-3", children: _jsx("span", { className: `inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${user.isActive ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-600'}`, children: user.isActive ? 'Active' : 'Inactive' }) }), _jsx("td", { className: "px-4 py-3 text-gray-400 text-xs", children: user.lastSeenAt ? new Date(user.lastSeenAt).toLocaleDateString() : 'Never' }), _jsx("td", { className: "px-4 py-3 text-right", children: editable ? (_jsx("button", { onClick: () => toggleUserMutation.mutate({ userId: user.id, isActive: !user.isActive }), className: `text-xs font-medium px-3 py-1 rounded-lg border transition-colors ${user.isActive ? 'border-red-400 text-red-400 hover:bg-red-900/30' : 'border-green-400 text-green-400 hover:bg-green-900/30'}`, children: user.isActive ? 'Deactivate' : 'Activate' })) : (_jsx("span", { className: "text-xs text-gray-500 italic", children: "protected" })) })] }, user.id));
                                    }) })] }) }))] })), activeTab === 'organisation' && (_jsxs("div", { className: "max-w-lg", children: [_jsx("p", { className: "text-sm text-gray-400 mb-4", children: "Describe your company, product, ideal customer profile, and value proposition. This context will be used by AI features to personalise generated emails and call simulations." }), aboutOrgError && _jsx("div", { className: "mb-4 bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-sm text-red-700", children: aboutOrgError }), aboutOrgSaved && _jsx("div", { className: "mb-4 bg-green-50 border border-green-200 rounded-lg px-3 py-2 text-sm text-green-700", children: "Saved successfully." }), aboutOrgEditing ? (_jsxs("div", { className: "space-y-3", children: [_jsx("textarea", { autoFocus: true, rows: 8, value: aboutOrgValue, onChange: e => setAboutOrgValue(e.target.value), placeholder: "e.g. We sell a B2B SaaS platform for sales teams. Our ICP is SDR managers at mid-market SaaS companies...", className: "w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 resize-none" }), _jsxs("div", { className: "flex gap-3", children: [_jsx("button", { onClick: saveAboutOrg, className: "px-4 py-2 bg-brand-600 text-white text-sm font-medium rounded-lg hover:bg-brand-700", children: "Save" }), _jsx("button", { onClick: () => { setAboutOrgEditing(false); setAboutOrgError(null); }, className: "px-4 py-2 text-gray-600 text-sm font-medium rounded-lg hover:bg-gray-100", children: "Cancel" })] })] })) : (_jsxs("div", { className: "space-y-3", children: [_jsx("div", { className: "bg-gray-800 border border-gray-700 rounded-lg px-4 py-3 min-h-[100px]", children: tenant?.about
                                    ? _jsx("p", { className: "text-sm text-gray-100 whitespace-pre-wrap", children: tenant.about })
                                    : _jsx("p", { className: "text-sm text-gray-500 italic", children: "No organisation description yet." }) }), _jsx("button", { onClick: () => { setAboutOrgEditing(true); setAboutOrgValue(tenant?.about ?? ''); }, className: "px-4 py-2 bg-brand-600 text-white text-sm font-medium rounded-lg hover:bg-brand-700", children: tenant?.about ? 'Edit' : 'Add description' })] }))] })), activeTab === 'ai-settings' && (_jsxs("div", { className: "max-w-lg", children: [_jsx("p", { className: "text-sm text-gray-400 mb-6", children: "Provide your own AI provider keys. If left blank, the platform default keys will be used. Keys are encrypted at rest." }), keysError && _jsx("div", { className: "mb-4 bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-sm text-red-700", children: keysError }), keysSaved && _jsx("div", { className: "mb-4 bg-green-50 border border-green-200 rounded-lg px-3 py-2 text-sm text-green-700", children: "API keys saved successfully." }), _jsx("div", { className: "space-y-5", children: [
                            { id: 'openai', label: 'OpenAI API Key', value: openaiKey, set: setOpenaiKey, placeholder: 'sk-...' },
                            { id: 'gemini', label: 'Google Gemini API Key', value: geminiKey, set: setGeminiKey, placeholder: 'AIza...' },
                            { id: 'anthropic', label: 'Anthropic API Key', value: anthropicKey, set: setAnthropicKey, placeholder: 'sk-ant-...' },
                        ].map(({ id, label, value, set, placeholder }) => (_jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-1", children: label }), _jsxs("div", { className: "relative", children: [_jsx("input", { type: showKeys[id] ? 'text' : 'password', value: value, onChange: (e) => set(e.target.value), placeholder: placeholder, className: "w-full px-3 py-2.5 pr-10 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 font-mono" }), _jsx("button", { type: "button", onClick: () => setShowKeys(p => ({ ...p, [id]: !p[id] })), className: "absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600", children: showKeys[id] ? (_jsx("svg", { className: "w-4 h-4", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: _jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" }) })) : (_jsxs("svg", { className: "w-4 h-4", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: [_jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M15 12a3 3 0 11-6 0 3 3 0 016 0z" }), _jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" })] })) })] })] }, id))) }), _jsx("button", { onClick: () => saveKeysMutation.mutate(), disabled: saveKeysMutation.isPending, className: "mt-6 px-6 py-2.5 bg-brand-600 text-white text-sm font-medium rounded-lg hover:bg-brand-700 disabled:opacity-50", children: saveKeysMutation.isPending ? 'Saving...' : 'Save API Keys' })] })), activeTab === 'train-prompts' && tenantId && (_jsx(TrainPromptsTab, { tenantId: tenantId })), showInviteModal && tenantId && (_jsx(InviteModal, { tenantId: tenantId, callerRole: role, onClose: () => setShowInviteModal(false) }))] }));
}
const SYSTEM_PROMPT_META = [
    { key: 'chat_system', label: 'Prospect System Prompt', description: 'Base wrapper. Variables: {{name}}, {{title}}, {{company}}, {{callType}}, {{language}}, {{difficultyLabel}}, {{difficultyPrompt}}' },
    { key: 'coach_system', label: 'Coach System Prompt', description: 'System prompt for post-call coaching analysis' },
];
const MATRIX_CALL_TYPES = [
    { id: 'cold_call', label: 'Cold Call' },
    { id: 'discovery', label: 'Discovery' },
    { id: 'demo', label: 'Demo' },
    { id: 'closing', label: 'Closing' },
    { id: 'negotiation', label: 'Negotiation' },
];
const MATRIX_DIFFICULTIES = [
    { id: 'warm', label: 'Warm', color: 'bg-green-900/30 border-green-700/50', textColor: 'text-green-400' },
    { id: 'realistic', label: 'Realistic', color: 'bg-yellow-900/30 border-yellow-700/50', textColor: 'text-yellow-400' },
    { id: 'brutal', label: 'Brutal', color: 'bg-red-900/30 border-red-700/50', textColor: 'text-red-400' },
];
function PromptEditor({ promptKey, label, description, overrideMap, globalMap, tenantId, queryClient, }) {
    const [editValue, setEditValue] = useState(null);
    const [saved, setSaved] = useState(false);
    const isOverridden = promptKey in overrideMap;
    const isEditing = editValue !== null;
    const globalDefault = globalMap[promptKey] ?? '';
    const saveMutation = useMutation({
        mutationFn: (text) => trainPromptsApi.setOverride(tenantId, promptKey, text),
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
    return (_jsxs("div", { className: "bg-gray-900 border border-gray-700 rounded-xl p-4 space-y-2", children: [_jsxs("div", { className: "flex items-center justify-between gap-2", children: [_jsxs("div", { children: [_jsx("span", { className: "text-sm font-medium text-white", children: label }), isOverridden
                                ? _jsx("span", { className: "ml-2 text-xs px-1.5 py-0.5 rounded-full bg-brand-900 text-brand-400 border border-brand-700", children: "custom" })
                                : _jsx("span", { className: "ml-2 text-xs px-1.5 py-0.5 rounded-full bg-gray-800 text-gray-500 border border-gray-700", children: "global default" })] }), isOverridden && !isEditing && (_jsx("button", { onClick: () => resetMutation.mutate(), disabled: resetMutation.isPending, className: "text-xs text-gray-500 hover:text-theme-danger transition-colors", children: "Reset to global" }))] }), _jsx("p", { className: "text-xs text-gray-500", children: description }), isEditing ? (_jsxs("div", { className: "space-y-3", children: [_jsx("textarea", { rows: 8, value: editValue, onChange: (e) => setEditValue(e.target.value), className: "w-full bg-gray-800 border border-gray-600 rounded-lg px-3 py-2 text-sm text-gray-100 font-mono focus:outline-none focus:ring-2 focus:ring-brand-500 resize-y" }), globalDefault && (_jsxs("div", { children: [_jsx("p", { className: "text-xs text-gray-600 mb-1", children: "Global default (reference):" }), _jsx("div", { className: "bg-gray-800/50 border border-gray-700 rounded-lg px-3 py-2 text-xs text-gray-500 font-mono whitespace-pre-wrap max-h-32 overflow-y-auto", children: globalDefault })] })), _jsxs("div", { className: "flex gap-2", children: [_jsx("button", { onClick: () => saveMutation.mutate(editValue), disabled: saveMutation.isPending, className: "px-3 py-1.5 bg-brand-600 text-white text-xs font-medium rounded-lg hover:bg-brand-700 disabled:opacity-50", children: saveMutation.isPending ? 'Saving…' : 'Save' }), _jsx("button", { onClick: () => setEditValue(null), className: "px-3 py-1.5 text-gray-400 text-xs font-medium rounded-lg hover:bg-gray-800", children: "Cancel" })] })] })) : (_jsxs("div", { className: "space-y-2", children: [_jsx("div", { className: "bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-xs text-gray-300 font-mono whitespace-pre-wrap max-h-48 overflow-y-auto cursor-pointer hover:border-gray-500 transition-colors", onClick: () => setEditValue(overrideMap[promptKey] ?? globalDefault), children: isOverridden
                            ? overrideMap[promptKey]
                            : globalDefault
                                ? _jsx("span", { className: "text-gray-500", children: globalDefault })
                                : _jsx("span", { className: "italic text-gray-600", children: "No default found \u2014 click to add override" }) }), saved && _jsx("p", { className: "text-xs text-green-400", children: "Saved." }), !isOverridden && (_jsx("button", { onClick: () => setEditValue(globalDefault), className: "text-xs text-brand-400 hover:text-brand-300 transition-colors", children: "+ Override for this workspace" }))] }))] }));
}
function MatrixCellEditor({ callTypeId, difficultyId, difficultyLabel, difficultyStyle, overrideMap, globalMap, tenantId, queryClient, }) {
    const [open, setOpen] = useState(false);
    const [editValue, setEditValue] = useState('');
    const [showGlobal, setShowGlobal] = useState(false);
    const promptKey = `chat_matrix_${callTypeId}_${difficultyId}`;
    const isOverridden = promptKey in overrideMap;
    const globalDefault = globalMap[promptKey] ?? '';
    const displayText = isOverridden ? overrideMap[promptKey] : globalDefault;
    const saveMutation = useMutation({
        mutationFn: (text) => trainPromptsApi.setOverride(tenantId, promptKey, text),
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
    return (_jsxs(_Fragment, { children: [_jsxs("button", { onClick: handleOpen, className: `w-full text-left px-3 py-2 rounded-lg border text-xs transition-colors hover:opacity-90 ${difficultyStyle.color}`, children: [_jsxs("div", { className: "flex items-center gap-1.5 mb-1", children: [_jsx("span", { className: `font-medium ${difficultyStyle.textColor}`, children: difficultyLabel }), isOverridden
                                ? _jsx("span", { className: "text-xs opacity-70 text-white", children: "\u2022 custom" })
                                : _jsx("span", { className: "text-xs text-gray-600", children: "\u2022 default" })] }), _jsx("p", { className: "text-gray-400 leading-relaxed line-clamp-2", children: displayText ? displayText.slice(0, 80) + (displayText.length > 80 ? '…' : '') : _jsx("span", { className: "italic text-gray-600", children: "empty" }) })] }), open && (_jsx("div", { className: "fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4", onClick: () => setOpen(false), children: _jsxs("div", { className: "bg-gray-900 border border-gray-700 rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col", onClick: (e) => e.stopPropagation(), children: [_jsxs("div", { className: "flex items-center justify-between px-5 py-4 border-b border-gray-700", children: [_jsxs("div", { children: [_jsxs("p", { className: "text-sm font-semibold text-white", children: [MATRIX_CALL_TYPES.find((c) => c.id === callTypeId)?.label, " \u2014 ", difficultyLabel] }), _jsxs("p", { className: "text-xs text-gray-500 mt-0.5", children: [promptKey, " \u00B7 ", isOverridden ? _jsx("span", { className: "text-brand-400", children: "custom override" }) : _jsx("span", { className: "text-gray-500", children: "global default" })] })] }), _jsx("button", { onClick: () => setOpen(false), className: "text-gray-400 hover:text-white", children: _jsx("svg", { className: "w-5 h-5", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: _jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M6 18L18 6M6 6l12 12" }) }) })] }), _jsxs("div", { className: "flex-1 overflow-y-auto p-5 space-y-4", children: [_jsxs("div", { children: [_jsx("label", { className: "block text-xs font-medium text-gray-400 mb-1.5", children: isOverridden ? 'Workspace override' : 'Editing global default (will become workspace override on save)' }), _jsx("textarea", { rows: 12, value: editValue, onChange: (e) => setEditValue(e.target.value), className: "w-full bg-gray-800 border border-gray-600 rounded-lg px-3 py-2 text-sm text-gray-100 font-mono focus:outline-none focus:ring-2 focus:ring-brand-500 resize-y" })] }), isOverridden && globalDefault && (_jsxs("div", { children: [_jsxs("button", { onClick: () => setShowGlobal((v) => !v), className: "text-xs text-gray-500 hover:text-gray-300 transition-colors flex items-center gap-1", children: [_jsx("span", { children: showGlobal ? '▾' : '▸' }), " Global default (reference)"] }), showGlobal && (_jsx("div", { className: "mt-2 bg-gray-800/50 border border-gray-700 rounded-lg px-3 py-2 text-xs text-gray-500 font-mono whitespace-pre-wrap max-h-40 overflow-y-auto", children: globalDefault }))] }))] }), _jsxs("div", { className: "flex items-center justify-between gap-3 px-5 py-4 border-t border-gray-700", children: [_jsx("div", { children: isOverridden && (_jsx("button", { onClick: () => resetMutation.mutate(), disabled: resetMutation.isPending, className: "text-xs text-red-400 hover:text-red-300 transition-colors", children: resetMutation.isPending ? 'Resetting…' : 'Reset to global default' })) }), _jsxs("div", { className: "flex gap-2", children: [_jsx("button", { onClick: () => setOpen(false), className: "px-4 py-2 text-sm text-gray-400 rounded-lg hover:bg-gray-800", children: "Cancel" }), _jsx("button", { onClick: () => saveMutation.mutate(editValue), disabled: saveMutation.isPending, className: "px-4 py-2 bg-brand-600 text-white text-sm font-medium rounded-lg hover:bg-brand-700 disabled:opacity-50", children: saveMutation.isPending ? 'Saving…' : 'Save Override' })] })] })] }) }))] }));
}
function TrainPromptsTab({ tenantId }) {
    const queryClient = useQueryClient();
    const [trainTab, setTrainTab] = useState('matrix');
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
        return _jsx("div", { className: "flex justify-center py-12", children: _jsx("div", { className: "w-6 h-6 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" }) });
    }
    return (_jsxs("div", { className: "space-y-5", children: [_jsx("div", { className: "flex items-center gap-1 p-1 bg-gray-800 rounded-lg w-fit", children: [['matrix', 'Behavior Matrix'], ['system', 'System Prompts']].map(([id, label]) => (_jsx("button", { onClick: () => setTrainTab(id), className: `px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${trainTab === id ? 'bg-gray-900 text-white' : 'text-gray-400 hover:text-white'}`, children: label }, id))) }), trainTab === 'matrix' && (_jsxs("div", { children: [_jsx("p", { className: "text-sm text-gray-400 mb-4", children: "One prompt per cell (call type \u00D7 difficulty). Click any cell to view or override for this workspace." }), _jsx("div", { className: "overflow-x-auto", children: _jsxs("table", { className: "w-full border-collapse", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { className: "text-left text-xs font-medium text-gray-500 pb-2 pr-3 w-32", children: "Call type" }), MATRIX_DIFFICULTIES.map((d) => (_jsx("th", { className: `text-xs font-semibold pb-2 px-2 text-center ${d.textColor}`, children: d.label }, d.id)))] }) }), _jsx("tbody", { children: MATRIX_CALL_TYPES.map((ct) => (_jsxs("tr", { children: [_jsx("td", { className: "text-xs font-medium text-gray-300 pr-3 py-1.5 align-top whitespace-nowrap", children: ct.label }), MATRIX_DIFFICULTIES.map((d) => (_jsx("td", { className: "px-1.5 py-1.5 align-top min-w-[160px]", children: _jsx(MatrixCellEditor, { callTypeId: ct.id, difficultyId: d.id, difficultyLabel: d.label, difficultyStyle: { color: d.color, textColor: d.textColor }, overrideMap: overrideMap, globalMap: globalMap, tenantId: tenantId, queryClient: queryClient }) }, d.id)))] }, ct.id))) })] }) })] })), trainTab === 'system' && (_jsxs("div", { className: "max-w-2xl space-y-4", children: [_jsx("p", { className: "text-sm text-gray-400", children: "Override the wrapper system prompts. These apply to all call types and difficulties." }), SYSTEM_PROMPT_META.map(({ key, label, description }) => (_jsx(PromptEditor, { promptKey: key, label: label, description: description, overrideMap: overrideMap, globalMap: globalMap, tenantId: tenantId, queryClient: queryClient }, key)))] }))] }));
}
