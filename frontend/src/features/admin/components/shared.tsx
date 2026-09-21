import type { TenantPlan } from '../../../types';
import { Badge } from '../../../components/ui';
import { PLAN_COLORS } from '../../../lib/styles';

export { PLAN_COLORS };

export function PlanBadge({ plan }: { plan: TenantPlan | string }) {
  // The fallback is for a plan the server knows about and this build does not, so
  // it has to be neutral rather than a colour that implies a tier.
  const color = PLAN_COLORS[plan as TenantPlan] ?? 'bg-surface-input text-content-muted';
  return (
    <Badge weight="semibold" className={color}>
      {plan.charAt(0).toUpperCase() + plan.slice(1)}
    </Badge>
  );
}

export function StatusBadge({ active }: { active: boolean }) {
  return (
    <Badge
      className={
        active ? 'bg-success-surface text-success-on' : 'bg-danger-surface text-danger-on'
      }
    >
      {active ? 'Active' : 'Inactive'}
    </Badge>
  );
}
