import { jsx as _jsx } from "react/jsx-runtime";
export function RoleBadge({ role }) {
    const colors = {
        superadmin: 'bg-red-100 text-red-700',
        owner: 'bg-purple-100 text-purple-700',
        admin: 'bg-blue-100 text-blue-700',
        user: 'bg-gray-100 text-gray-600',
    };
    return (_jsx("span", { className: `inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${colors[role] ?? 'bg-gray-100 text-gray-600'}`, children: role }));
}
