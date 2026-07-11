import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { tenantApi } from '../../../api/gateway';
export function AssignUserModal({ user, tenants, onClose, }) {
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
