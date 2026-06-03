import type { TenantPlan } from '../../../types';
import { Badge } from '../../../components/ui';
import { PLAN_COLORS } from '../../../lib/styles';

export { PLAN_COLORS };

export function PlanBadge({ plan }: { plan: TenantPlan | string }) {
  const color = PLAN_COLORS[plan as TenantPlan] ?? 'bg-gray-100 text-gray-600';
  return (
    <Badge weight="semibold" className={color}>
      {plan.charAt(0).toUpperCase() + plan.slice(1)}
    </Badge>
  );
}

export function StatusBadge({ active }: { active: boolean }) {
  return (
    <Badge className={active ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-600'}>
      {active ? 'Active' : 'Inactive'}
    </Badge>
  );
}
