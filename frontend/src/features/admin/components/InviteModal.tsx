import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { tenantApi } from '../../../api/gateway';
import { qk } from '../../../api/queryKeys';
import { useFormMutation } from '../../../hooks/useFormMutation';
import { Modal, TextInput, Select, FormError } from '../../../components/ui';
import { btnPrimary, btnSecondary } from '../../../lib/styles';
import { assignableRoles } from '../../../lib/roles';
import type { UserRole } from '../../../types';

export function InviteModal({
  tenantId,
  callerRole,
  onClose,
}: {
  tenantId: string;
  callerRole: UserRole | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState('user');

  const roles = assignableRoles(callerRole);

  const { mutate, isPending, errorMessage } = useFormMutation({
    mutationFn: () => tenantApi.inviteUser(tenantId, { email, fullName, role }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: qk.tenantUsers(tenantId) });
      onClose();
    },
  });

  return (
    <Modal onClose={onClose} title="Invite User" zIndex={50}>
      <FormError message={errorMessage} className="mb-4" />
      <form onSubmit={(e) => { e.preventDefault(); mutate(); }} className="space-y-4">
        <TextInput label="Full name" type="text" required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Jane Smith" />
        <TextInput label="Email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="jane@company.com" />
        <Select label="Role" value={role} onChange={(e) => setRole(e.target.value)}>
          {roles.map((r) => (
            <option key={r} value={r} style={{ background: 'rgb(var(--surface-page))' }}>{r.charAt(0).toUpperCase() + r.slice(1)}</option>
          ))}
        </Select>
        <div className="flex gap-3 pt-2">
          <button type="button" onClick={onClose} className={btnSecondary}>Cancel</button>
          <button type="submit" disabled={isPending} className={btnPrimary}>
            {isPending ? 'Inviting...' : 'Send Invite'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
