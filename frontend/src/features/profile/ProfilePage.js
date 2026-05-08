import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../contexts/AuthContext';
import { useTenant } from '../../contexts/TenantContext';
import { userApi, tenantApi } from '../../api/gateway';
import { supabase } from '../../lib/supabase';
function Section({ title, children }) {
    return (_jsxs("div", { className: "bg-gray-900 border border-gray-700 rounded-xl p-6", children: [_jsx("h2", { className: "text-sm font-semibold text-white mb-4", children: title }), children] }));
}
function Field({ label, value }) {
    return (_jsxs("div", { className: "flex flex-col gap-0.5", children: [_jsx("span", { className: "text-xs text-gray-400", children: label }), _jsx("span", { className: "text-sm text-white font-medium", children: value || '—' })] }));
}
export function ProfilePage() {
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const { user, signOut } = useAuth();
    const { tenant, role, refresh: refreshTenant } = useTenant();
    const [nameEdit, setNameEdit] = useState(false);
    const [nameValue, setNameValue] = useState('');
    const [nameError, setNameError] = useState('');
    const [aboutMeEdit, setAboutMeEdit] = useState(false);
    const [aboutMeValue, setAboutMeValue] = useState('');
    const [aboutMeError, setAboutMeError] = useState('');
    const [aboutOrgEdit, setAboutOrgEdit] = useState(false);
    const [aboutOrgValue, setAboutOrgValue] = useState('');
    const [aboutOrgError, setAboutOrgError] = useState('');
    const [aboutOrgSaving, setAboutOrgSaving] = useState(false);
    const [pwMode, setPwMode] = useState(false);
    const [pw, setPw] = useState({ current: '', next: '', confirm: '' });
    const [pwError, setPwError] = useState('');
    const [pwSuccess, setPwSuccess] = useState(false);
    const [deleteConfirm, setDeleteConfirm] = useState(false);
    const [deleteInput, setDeleteInput] = useState('');
    const { data: profile, isLoading } = useQuery({
        queryKey: ['profile'],
        queryFn: userApi.getMe,
    });
    const updateMutation = useMutation({
        mutationFn: userApi.updateMe,
        onSuccess: (data) => {
            queryClient.setQueryData(['profile'], data);
            setNameEdit(false);
            setNameError('');
            setAboutMeEdit(false);
            setAboutMeError('');
        },
        onError: (_, vars) => {
            if ('aboutMe' in vars)
                setAboutMeError('Failed to save.');
            else
                setNameError('Failed to update name.');
        },
    });
    const deleteMutation = useMutation({
        mutationFn: userApi.deleteMe,
        onSuccess: async () => {
            await signOut();
            navigate('/');
        },
        onError: () => setDeleteInput(''),
    });
    const handleNameSave = () => {
        if (!nameValue.trim())
            return setNameError('Name cannot be empty.');
        updateMutation.mutate({ fullName: nameValue.trim() });
    };
    const handleAboutMeSave = () => {
        updateMutation.mutate({ aboutMe: aboutMeValue.trim() || null });
    };
    const handleAboutOrgSave = async () => {
        setAboutOrgSaving(true);
        setAboutOrgError('');
        try {
            await tenantApi.updateMe({ about: aboutOrgValue.trim() || null });
            await refreshTenant();
            setAboutOrgEdit(false);
        }
        catch {
            setAboutOrgError('Failed to save.');
        }
        finally {
            setAboutOrgSaving(false);
        }
    };
    const handlePasswordChange = async () => {
        setPwError('');
        setPwSuccess(false);
        if (!pw.next || pw.next.length < 8)
            return setPwError('Password must be at least 8 characters.');
        if (pw.next !== pw.confirm)
            return setPwError('Passwords do not match.');
        const { error } = await supabase.auth.updateUser({ password: pw.next });
        if (error)
            return setPwError(error.message);
        setPwSuccess(true);
        setPw({ current: '', next: '', confirm: '' });
        setTimeout(() => { setPwMode(false); setPwSuccess(false); }, 2000);
    };
    const joinedDate = profile?.createdAt
        ? new Date(profile.createdAt).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
        : '—';
    if (isLoading) {
        return (_jsx("div", { className: "flex items-center justify-center h-64 text-sm text-gray-400", children: "Loading..." }));
    }
    return (_jsxs("div", { className: "max-w-2xl mx-auto px-4 py-8 space-y-4", children: [_jsxs("div", { className: "flex items-center justify-between mb-2", children: [_jsx("h1", { className: "text-lg font-bold text-white", children: "Account" }), _jsxs("button", { onClick: () => navigate(-1), className: "text-xs text-gray-400 hover:text-white flex items-center gap-1", children: [_jsx("svg", { className: "w-3.5 h-3.5", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: _jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M15 19l-7-7 7-7" }) }), "Back"] })] }), _jsx(Section, { title: "Profile", children: _jsxs("div", { className: "space-y-4", children: [_jsxs("div", { className: "grid grid-cols-2 gap-4", children: [_jsx(Field, { label: "Email", value: user?.email ?? '' }), _jsx(Field, { label: "Role", value: role ?? '—' }), _jsx(Field, { label: "Workspace", value: tenant?.name ?? '—' }), _jsx(Field, { label: "Joined", value: joinedDate })] }), _jsx("div", { className: "pt-2 border-t border-gray-700", children: nameEdit ? (_jsxs("div", { className: "space-y-2", children: [_jsx("label", { className: "text-xs text-gray-400", children: "Full name" }), _jsx("input", { autoFocus: true, type: "text", value: nameValue, onChange: e => setNameValue(e.target.value), onKeyDown: e => e.key === 'Enter' && handleNameSave(), placeholder: "Your name", className: "w-full bg-gray-800 border border-gray-600 text-white placeholder-gray-500 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500" }), nameError && _jsx("p", { className: "text-xs text-red-400", children: nameError }), _jsxs("div", { className: "flex gap-2", children: [_jsx("button", { onClick: handleNameSave, disabled: updateMutation.isPending, className: "px-3 py-1.5 bg-brand-600 text-white text-xs font-medium rounded-lg hover:bg-brand-700 disabled:opacity-50", children: updateMutation.isPending ? 'Saving…' : 'Save' }), _jsx("button", { onClick: () => { setNameEdit(false); setNameError(''); }, className: "px-3 py-1.5 text-gray-400 text-xs font-medium rounded-lg hover:bg-gray-800", children: "Cancel" })] })] })) : (_jsxs("div", { className: "flex items-center justify-between", children: [_jsxs("div", { children: [_jsx("span", { className: "text-xs text-gray-400", children: "Full name" }), _jsx("p", { className: "text-sm font-medium text-white mt-0.5", children: profile?.fullName || '—' })] }), _jsx("button", { onClick: () => { setNameEdit(true); setNameValue(profile?.fullName ?? ''); }, className: "text-xs text-brand-600 hover:text-brand-700 font-medium", children: "Edit" })] })) })] }) }), _jsx(Section, { title: "About me", children: aboutMeEdit ? (_jsxs("div", { className: "space-y-2", children: [_jsx("textarea", { autoFocus: true, rows: 4, value: aboutMeValue, onChange: e => setAboutMeValue(e.target.value), placeholder: "Tell your team a bit about yourself, your role, what you sell...", className: "w-full bg-gray-800 border border-gray-600 text-white placeholder-gray-500 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 resize-none" }), aboutMeError && _jsx("p", { className: "text-xs text-red-400", children: aboutMeError }), _jsxs("div", { className: "flex gap-2", children: [_jsx("button", { onClick: handleAboutMeSave, disabled: updateMutation.isPending, className: "px-3 py-1.5 bg-brand-600 text-white text-xs font-medium rounded-lg hover:bg-brand-700 disabled:opacity-50", children: updateMutation.isPending ? 'Saving…' : 'Save' }), _jsx("button", { onClick: () => { setAboutMeEdit(false); setAboutMeError(''); }, className: "px-3 py-1.5 text-gray-400 text-xs font-medium rounded-lg hover:bg-gray-800", children: "Cancel" })] })] })) : (_jsxs("div", { className: "flex items-start justify-between gap-4", children: [_jsx("p", { className: "text-sm text-gray-300 whitespace-pre-wrap flex-1", children: profile?.aboutMe || _jsx("span", { className: "text-gray-400 italic", children: "No bio yet." }) }), _jsx("button", { onClick: () => { setAboutMeEdit(true); setAboutMeValue(profile?.aboutMe ?? ''); }, className: "text-xs text-brand-600 hover:text-brand-700 font-medium flex-shrink-0", children: "Edit" })] })) }), _jsx(Section, { title: "About organisation", children: aboutOrgEdit && (role === 'owner' || role === 'admin' || role === 'superadmin') ? (_jsxs("div", { className: "space-y-2", children: [_jsx("textarea", { autoFocus: true, rows: 4, value: aboutOrgValue, onChange: e => setAboutOrgValue(e.target.value), placeholder: "Describe your company, product, ICP, value proposition...", className: "w-full bg-gray-800 border border-gray-600 text-white placeholder-gray-500 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 resize-none" }), aboutOrgError && _jsx("p", { className: "text-xs text-red-400", children: aboutOrgError }), _jsxs("div", { className: "flex gap-2", children: [_jsx("button", { onClick: handleAboutOrgSave, disabled: aboutOrgSaving, className: "px-3 py-1.5 bg-brand-600 text-white text-xs font-medium rounded-lg hover:bg-brand-700 disabled:opacity-50", children: aboutOrgSaving ? 'Saving…' : 'Save' }), _jsx("button", { onClick: () => { setAboutOrgEdit(false); setAboutOrgError(''); }, className: "px-3 py-1.5 text-gray-400 text-xs font-medium rounded-lg hover:bg-gray-800", children: "Cancel" })] })] })) : (_jsxs("div", { className: "flex items-start justify-between gap-4", children: [_jsx("p", { className: "text-sm text-gray-300 whitespace-pre-wrap flex-1", children: tenant?.about || _jsx("span", { className: "text-gray-400 italic", children: "No organisation description yet." }) }), (role === 'owner' || role === 'admin' || role === 'superadmin') && (_jsx("button", { onClick: () => { setAboutOrgEdit(true); setAboutOrgValue(tenant?.about ?? ''); }, className: "text-xs text-brand-600 hover:text-brand-700 font-medium flex-shrink-0", children: "Edit" }))] })) }), _jsx(Section, { title: "Password", children: pwMode ? (_jsxs("div", { className: "space-y-3", children: [_jsx("div", { className: "space-y-2", children: ['next', 'confirm'].map(k => (_jsx("input", { type: "password", value: pw[k], onChange: e => setPw(p => ({ ...p, [k]: e.target.value })), placeholder: k === 'next' ? 'New password' : 'Confirm new password', className: "w-full bg-gray-800 border border-gray-600 text-white placeholder-gray-500 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500" }, k))) }), pwError && _jsx("p", { className: "text-xs text-red-400", children: pwError }), pwSuccess && _jsx("p", { className: "text-xs text-green-400", children: "Password updated." }), _jsxs("div", { className: "flex gap-2", children: [_jsx("button", { onClick: handlePasswordChange, className: "px-3 py-1.5 bg-brand-600 text-white text-xs font-medium rounded-lg hover:bg-brand-700", children: "Update password" }), _jsx("button", { onClick: () => { setPwMode(false); setPwError(''); setPw({ current: '', next: '', confirm: '' }); }, className: "px-3 py-1.5 text-gray-400 text-xs font-medium rounded-lg hover:bg-gray-800", children: "Cancel" })] })] })) : (_jsxs("div", { className: "flex items-center justify-between", children: [_jsx("p", { className: "text-sm text-gray-400", children: "\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022" }), _jsx("button", { onClick: () => setPwMode(true), className: "text-xs text-brand-600 hover:text-brand-700 font-medium", children: "Change" })] })) }), _jsx(Section, { title: "Danger zone", children: !deleteConfirm ? (_jsxs("div", { className: "flex items-center justify-between", children: [_jsxs("div", { children: [_jsx("p", { className: "text-sm text-white font-medium", children: "Delete account" }), _jsx("p", { className: "text-xs text-gray-400 mt-0.5", children: "Permanently remove your account and all data." })] }), _jsx("button", { onClick: () => setDeleteConfirm(true), className: "px-3 py-1.5 bg-red-900/20 text-red-400 text-xs font-medium rounded-lg hover:bg-red-900/40 border border-red-400", children: "Delete" })] })) : (_jsxs("div", { className: "space-y-3", children: [_jsxs("div", { className: "p-3 bg-red-900/20 border border-red-800 rounded-lg", children: [_jsx("p", { className: "text-sm font-semibold text-red-300", children: "This cannot be undone." }), _jsxs("p", { className: "text-xs text-red-400 mt-1", children: ["Your account, usage history, and access will be permanently deleted. Type ", _jsx("strong", { children: "DELETE" }), " to confirm."] })] }), _jsx("input", { autoFocus: true, type: "text", value: deleteInput, onChange: e => setDeleteInput(e.target.value), placeholder: "Type DELETE to confirm", className: "w-full bg-gray-800 border border-red-700 text-white placeholder-gray-500 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-500" }), _jsxs("div", { className: "flex gap-2", children: [_jsx("button", { onClick: () => deleteMutation.mutate(), disabled: deleteInput !== 'DELETE' || deleteMutation.isPending, className: "px-3 py-1.5 bg-red-600 text-white text-xs font-medium rounded-lg hover:bg-red-700 disabled:opacity-40", children: deleteMutation.isPending ? 'Deleting…' : 'Permanently delete' }), _jsx("button", { onClick: () => { setDeleteConfirm(false); setDeleteInput(''); }, className: "px-3 py-1.5 text-gray-400 text-xs font-medium rounded-lg hover:bg-gray-800", children: "Cancel" })] })] })) })] }));
}
