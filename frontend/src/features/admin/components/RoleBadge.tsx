import { useTranslation } from 'react-i18next';
import { Badge } from '../../../components/ui';

/**
 * A member's role, named in the interface language.
 *
 * It printed the raw role id ("owner", "user") in light-theme palette pills — `bg-purple-100
 * text-purple-700` and friends — which sat as pale candy on the dark admin table and gave "owner" a
 * purple that meant nothing anywhere else. Seniority climbs through the brand tints instead, and the
 * one role that crosses tenants keeps the warning hue.
 */
const ROLE_CLASS: Record<string, string> = {
  superadmin: 'border-warning-border bg-warning-surface text-warning-on',
  owner: 'border-brand/50 bg-brand-surface text-brand-on',
  admin: 'border-brand-border bg-brand-surface text-brand-on',
  user: 'border-brand-border text-content-secondary',
};

export function RoleBadge({ role }: { role: string }) {
  const { t } = useTranslation('common');
  return (
    <Badge className={`border ${ROLE_CLASS[role] ?? ROLE_CLASS.user}`}>
      {t(`roles.${role}`, { defaultValue: role })}
    </Badge>
  );
}
