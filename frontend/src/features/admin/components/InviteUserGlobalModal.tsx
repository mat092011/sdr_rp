import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { tenantApi } from '../../../api/gateway';
import { qk } from '../../../api/queryKeys';
import { useFormMutation } from '../../../hooks/useFormMutation';
import { Modal, TextInput, Select, FormError, Button } from '../../../components/ui';
import type { Tenant } from '../../../types';

export function InviteUserGlobalModal({ tenants, onClose }: { tenants: Tenant[]; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [tenantId, setTenantId] = useState(tenants[0]?.id ?? '');
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState('user');

  const { mutate, isPending, errorMessage } = useFormMutation({
    mutationFn: () => tenantApi.inviteUser(tenantId, { email, fullName, role }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: qk.adminUsers });
      onClose();
    },
  });

  return (
    <Modal onClose={onClose} title="Invite User" zIndex={50}>
      <FormError message={errorMessage} className="mb-4" />
      <form onSubmit={(e) => { e.preventDefault(); mutate(); }} className="space-y-4">
        <Select label="Tenant" required value={tenantId} onChange={(e) => setTenantId(e.target.value)}>
          {tenants.map((t) => (
            <option key={t.id} value={t.id} style={{ background: 'rgb(var(--surface-page))' }}>{t.name}</option>
          ))}
        </Select>
        <TextInput label="Full name" type="text" required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Jane Smith" />
        <TextInput label="Email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="jane@company.com" />
        <Select label="Role" value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="user" style={{ background: 'rgb(var(--surface-page))' }}>User</option>
          <option value="admin" style={{ background: 'rgb(var(--surface-page))' }}>Admin</option>
          <option value="owner" style={{ background: 'rgb(var(--surface-page))' }}>Owner</option>
          <option value="superadmin" style={{ background: 'rgb(var(--surface-page))' }}>Super Admin</option>
        </Select>
        <div className="flex gap-3 pt-2">
          {/* Inside the form on purpose — see NewTenantModal. */}
          <Button variant="secondary" onClick={onClose} className="flex-1">Cancel</Button>
          <Button type="submit" disabled={isPending || !tenantId} className="flex-1">
            {isPending ? 'Inviting...' : 'Send Invite'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
