import type { TenantPlan } from '../../../types';

export const PLAN_COLORS: Record<TenantPlan, string> = {
  demo: 'bg-amber-100 text-amber-700',
  starter: 'bg-blue-100 text-blue-700',
  pro: 'bg-indigo-100 text-indigo-700',
  enterprise: 'bg-purple-100 text-purple-700',
};

export function PlanBadge({ plan }: { plan: TenantPlan | string }) {
  const color = PLAN_COLORS[plan as TenantPlan] ?? 'bg-gray-100 text-gray-600';
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${color}`}>
      {plan.charAt(0).toUpperCase() + plan.slice(1)}
    </span>
  );
}

export function StatusBadge({ active }: { active: boolean }) {
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${active ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-600'}`}>
      {active ? 'Active' : 'Inactive'}
    </span>
  );
}
