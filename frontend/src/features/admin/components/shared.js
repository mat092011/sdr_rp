import { jsx as _jsx } from "react/jsx-runtime";
export const PLAN_COLORS = {
    demo: 'bg-amber-100 text-amber-700',
    starter: 'bg-blue-100 text-blue-700',
    pro: 'bg-indigo-100 text-indigo-700',
    enterprise: 'bg-purple-100 text-purple-700',
};
export function PlanBadge({ plan }) {
    const color = PLAN_COLORS[plan] ?? 'bg-gray-100 text-gray-600';
    return (_jsx("span", { className: `inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${color}`, children: plan.charAt(0).toUpperCase() + plan.slice(1) }));
}
export function StatusBadge({ active }) {
    return (_jsx("span", { className: `inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${active ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-600'}`, children: active ? 'Active' : 'Inactive' }));
}
