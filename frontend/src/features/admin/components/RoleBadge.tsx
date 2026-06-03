import { Badge } from '../../../components/ui';

const ROLE_COLORS: Record<string, string> = {
  superadmin: 'bg-red-100 text-red-700',
  owner: 'bg-purple-100 text-purple-700',
  admin: 'bg-blue-100 text-blue-700',
  user: 'bg-gray-100 text-gray-600',
};

export function RoleBadge({ role }: { role: string }) {
  return <Badge className={ROLE_COLORS[role] ?? 'bg-gray-100 text-gray-600'}>{role}</Badge>;
}
