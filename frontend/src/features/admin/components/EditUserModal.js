import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { tenantApi } from '../../../api/gateway';
export function EditUserModal({ user, tenantId, onClose }) {
    const queryClient = useQueryClient();
    const { t } = useTranslation();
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
    return (_jsx("div", { className: "fixed inset-0 z-[70] flex items-center justify-center bg-black/50", onClick: onClose, children: _jsxs("div", { className: "bg-white rounded-2xl shadow-xl max-w-md w-full mx-4 p-6 max-h-[90vh] overflow-y-auto", onClick: (e) => e.stopPropagation(), children: [_jsxs("div", { className: "flex items-center justify-between mb-6", children: [_jsxs("div", { children: [_jsx("h2", { className: "text-lg font-semibold text-gray-900", children: t('admin.editUser.title') }), _jsx("p", { className: "text-sm text-gray-500", children: user.email })] }), _jsx("button", { onClick: onClose, className: "text-gray-400 hover:text-gray-600", children: _jsx("svg", { className: "w-5 h-5", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: _jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M6 18L18 6M6 6l12 12" }) }) })] }), error && _jsx("div", { className: "mb-4 bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-sm text-red-700", children: error }), _jsxs("div", { className: "space-y-4", children: [_jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-1", children: t('profile.fullName') }), _jsx("input", { type: "text", value: fullName, onChange: (e) => setFullName(e.target.value), className: "w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500" })] }), _jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-1", children: t('common.email') }), _jsx("input", { type: "text", value: user.email, disabled: true, className: "w-full px-3 py-2 border border-gray-200 rounded-lg text-sm bg-gray-50 text-gray-400 cursor-not-allowed" }), _jsx("p", { className: "text-xs text-gray-400 mt-1", children: t('admin.editUser.emailNote') })] }), _jsxs("div", { className: "grid grid-cols-2 gap-4", children: [_jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-1", children: t('common.role') }), _jsxs("select", { value: role, onChange: (e) => setRole(e.target.value), className: "w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 bg-white", children: [_jsx("option", { value: "user", children: "User" }), _jsx("option", { value: "admin", children: "Admin" }), _jsx("option", { value: "owner", children: "Owner" }), _jsx("option", { value: "superadmin", children: "Super Admin" })] })] }), _jsxs("div", { className: "flex flex-col justify-between", children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-1", children: t('common.status') }), _jsxs("button", { type: "button", onClick: () => setIsActive((v) => !v), className: `flex items-center gap-2 px-3 py-2 rounded-lg border text-sm font-medium transition-colors ${isActive ? 'border-green-200 bg-green-50 text-green-700' : 'border-red-200 bg-red-50 text-red-700'}`, children: [_jsx("span", { className: `w-2 h-2 rounded-full ${isActive ? 'bg-green-500' : 'bg-red-500'}` }), isActive ? t('common.active') : t('common.inactive')] })] })] }), _jsxs("div", { children: [_jsx("label", { className: "block text-sm font-medium text-gray-700 mb-1", children: t('admin.editUser.aboutMe') }), _jsx("textarea", { rows: 3, value: aboutMe, onChange: (e) => setAboutMe(e.target.value), placeholder: t('admin.editUser.aboutMePlaceholder'), className: "w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 resize-none" }), _jsx("p", { className: "text-xs text-gray-400 mt-1", children: t('admin.editUser.aboutMeNote') })] }), _jsxs("div", { className: "flex gap-3 pt-2", children: [_jsx("button", { type: "button", onClick: onClose, className: "flex-1 px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50", children: t('common.cancel') }), _jsx("button", { onClick: () => mutation.mutate(), disabled: mutation.isPending, className: "flex-1 px-4 py-2 text-sm font-medium text-white bg-brand-600 rounded-lg hover:bg-brand-700 disabled:opacity-50", children: mutation.isPending ? t('admin.keys.saving') : t('admin.tenants.saveChanges') })] })] })] }) }));
}
