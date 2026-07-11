import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { tenantApi } from '../../../api/gateway';
import { qk } from '../../../api/queryKeys';
import { ADMIN_LIVE_QUERY, STATIC_QUERY } from '../../../api/queryDefaults';
import { PlanBadge, StatusBadge } from './shared';
import { AssignUserModal } from './AssignUserModal';
import { EditUserModal } from './EditUserModal';
import { InviteUserGlobalModal } from './InviteUserGlobalModal';
export function UsersTab() {
    const queryClient = useQueryClient();
    const { t } = useTranslation();
    const [search, setSearch] = useState('');
    const [tenantFilter, setTenantFilter] = useState('');
    const [roleFilter, setRoleFilter] = useState('');
    const [assigningUser, setAssigningUser] = useState(null);
    const [editingUser, setEditingUser] = useState(null);
    const [showInviteModal, setShowInviteModal] = useState(false);
    const { data: tenants = [] } = useQuery({
        queryKey: qk.tenants,
        queryFn: () => tenantApi.list(),
        ...STATIC_QUERY,
    });
    const { data: allUsers = [], isLoading } = useQuery({
        queryKey: qk.adminUsers,
        queryFn: () => tenantApi.listAllUsers(),
        ...ADMIN_LIVE_QUERY,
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
        onSuccess: () => void queryClient.invalidateQueries({ queryKey: qk.adminUsers }),
    });
    const roleMutation = useMutation({
        mutationFn: ({ tenantId, userId, role }) => tenantApi.updateUser(tenantId, userId, { role }),
        onSuccess: () => void queryClient.invalidateQueries({ queryKey: qk.adminUsers }),
    });
    return (_jsxs("div", { children: [_jsxs("div", { className: "flex items-center gap-3 mb-5", children: [_jsxs("div", { className: "relative flex-1 max-w-xs", children: [_jsx("svg", { className: "absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: _jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" }) }), _jsx("input", { type: "text", value: search, onChange: (e) => setSearch(e.target.value), placeholder: t('admin.users.search'), className: "w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500" })] }), _jsxs("select", { value: tenantFilter, onChange: (e) => setTenantFilter(e.target.value), className: "px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 bg-white", children: [_jsx("option", { value: "", children: t('admin.users.allTenants') }), tenants.map((tt) => _jsx("option", { value: tt.id, children: tt.name }, tt.id))] }), _jsxs("select", { value: roleFilter, onChange: (e) => setRoleFilter(e.target.value), className: "px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 bg-white", children: [_jsx("option", { value: "", children: t('admin.users.allRoles') }), _jsx("option", { value: "superadmin", children: "Super Admin" }), _jsx("option", { value: "owner", children: "Owner" }), _jsx("option", { value: "admin", children: "Admin" }), _jsx("option", { value: "user", children: "User" })] }), _jsx("span", { className: "text-sm text-gray-400 whitespace-nowrap", children: t('admin.users.userCount', { count: filtered.length }) }), _jsxs("button", { onClick: () => setShowInviteModal(true), disabled: tenants.length === 0, className: "inline-flex items-center gap-2 px-4 py-2 bg-brand-600 text-white text-sm font-medium rounded-lg hover:bg-brand-700 disabled:opacity-50 whitespace-nowrap ml-auto", children: [_jsx("svg", { className: "w-4 h-4", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: _jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M12 4v16m8-8H4" }) }), t('admin.users.inviteUser')] })] }), isLoading ? (_jsx("div", { className: "flex justify-center py-16", children: _jsx("div", { className: "w-6 h-6 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" }) })) : filtered.length === 0 ? (_jsx("div", { className: "text-center py-16 text-sm text-gray-500", children: t('admin.users.noUsersMatch') })) : (_jsx("div", { className: "bg-gray-900 rounded-xl border border-gray-700 overflow-hidden", children: _jsxs("table", { className: "w-full text-sm", children: [_jsx("thead", { className: "bg-gray-800 border-b border-gray-700", children: _jsxs("tr", { children: [_jsx("th", { className: "text-left px-4 py-3 font-medium text-gray-400", children: t('admin.users.colName') }), _jsx("th", { className: "text-left px-4 py-3 font-medium text-gray-400", children: t('admin.users.colEmail') }), _jsx("th", { className: "text-left px-4 py-3 font-medium text-gray-400", children: t('admin.users.colTenant') }), _jsx("th", { className: "text-left px-4 py-3 font-medium text-gray-400", children: t('admin.users.colRole') }), _jsx("th", { className: "text-left px-4 py-3 font-medium text-gray-400", children: t('admin.users.colStatus') }), _jsx("th", { className: "text-left px-4 py-3 font-medium text-gray-400", children: t('admin.users.colLastSeen') }), _jsx("th", { className: "px-4 py-3" })] }) }), _jsx("tbody", { className: "divide-y divide-gray-700/50", children: filtered.map((user) => (_jsxs("tr", { className: `hover:bg-gray-800/40 ${user.isOrphaned ? 'opacity-60' : ''}`, children: [_jsx("td", { className: "px-4 py-3 font-medium text-white", children: user.fullName ?? '—' }), _jsx("td", { className: "px-4 py-3 text-gray-300 text-xs", children: user.email }), _jsx("td", { className: "px-4 py-3", children: user.isOrphaned ? (_jsx("span", { className: "text-xs text-amber-600 font-medium bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200", children: t('admin.users.noTenant') })) : (_jsxs("div", { className: "flex items-center gap-1.5", children: [_jsx("span", { className: "text-gray-200 text-xs", children: user.tenantName ?? '—' }), user.tenantPlan && _jsx(PlanBadge, { plan: user.tenantPlan })] })) }), _jsx("td", { className: "px-4 py-3", children: user.isOrphaned ? (_jsx("span", { className: "text-xs text-gray-400", children: "\u2014" })) : (_jsxs("select", { value: user.role, onChange: (e) => user.tenantId && roleMutation.mutate({ tenantId: user.tenantId, userId: user.id, role: e.target.value }), className: "text-xs border border-gray-200 rounded px-2 py-1 focus:outline-none focus:ring-1 focus:ring-brand-500 bg-white", children: [_jsx("option", { value: "user", children: "user" }), _jsx("option", { value: "admin", children: "admin" }), _jsx("option", { value: "owner", children: "owner" }), _jsx("option", { value: "superadmin", children: "superadmin" })] })) }), _jsx("td", { className: "px-4 py-3", children: user.isOrphaned
                                            ? _jsx("span", { className: "inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-700", children: t('admin.users.authOnly') })
                                            : _jsx(StatusBadge, { active: user.isActive }) }), _jsx("td", { className: "px-4 py-3 text-gray-400 text-xs", children: user.lastSeenAt ? new Date(user.lastSeenAt).toLocaleDateString() : t('admin.users.never') }), _jsx("td", { className: "px-4 py-3 text-right", children: _jsx("div", { className: "flex items-center justify-end gap-1", children: user.isOrphaned ? (_jsx("button", { onClick: () => setAssigningUser(user), className: "text-xs font-medium px-2.5 py-1 rounded-lg border border-brand-500 text-brand-400 hover:bg-brand-900/30 transition-colors", children: t('admin.users.assign') })) : user.tenantId ? (_jsxs(_Fragment, { children: [_jsx("button", { onClick: () => setEditingUser(user), className: "text-xs font-medium px-2.5 py-1 rounded-lg border border-gray-600 text-gray-300 hover:bg-gray-700", children: t('admin.users.edit') }), _jsx("button", { onClick: () => toggleMutation.mutate({ tenantId: user.tenantId, userId: user.id, isActive: !user.isActive }), className: `text-xs font-medium px-2.5 py-1 rounded-lg border transition-colors ${user.isActive ? 'border-red-400 text-red-400 hover:bg-red-900/30' : 'border-green-400 text-green-400 hover:bg-green-900/30'}`, children: user.isActive ? t('admin.users.deactivate') : t('admin.users.activate') })] })) : null }) })] }, user.id))) })] }) })), assigningUser && (_jsx(AssignUserModal, { user: assigningUser, tenants: tenants, onClose: () => setAssigningUser(null) })), editingUser && editingUser.tenantId && (_jsx(EditUserModal, { user: editingUser, tenantId: editingUser.tenantId, onClose: () => setEditingUser(null) })), showInviteModal && (_jsx(InviteUserGlobalModal, { tenants: tenants, onClose: () => setShowInviteModal(false) }))] }));
}
