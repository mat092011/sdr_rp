import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { tenantApi } from '../../../api/gateway';
import { qk } from '../../../api/queryKeys';
import { useFormMutation } from '../../../hooks/useFormMutation';
import { Modal, Select, FormError } from '../../../components/ui';
import { btnPrimary, btnSecondary } from '../../../lib/styles';
import type { Tenant } from '../../../types';
import { ConfirmSuperadminModal } from './ConfirmSuperadminModal';

export function AssignUserModal({
  user,
  tenants,
  onClose,
}: {
  user: { id: string; email: string; fullName: string | null };
  tenants: Tenant[];
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [tenantId, setTenantId] = useState(tenants[0]?.id ?? '');
  const [role, setRole] = useState('user');
  const [showSuperadminConfirm, setShowSuperadminConfirm] = useState(false);

  const { mutate, isPending, errorMessage } = useFormMutation({
    mutationFn: () =>
      tenantApi.assignOrphanedUser(user.id, {
        tenantId,
        role,
        fullName: user.fullName ?? undefined,
        confirmSuperadmin: role === 'superadmin' ? true : undefined,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: qk.adminUsers });
      onClose();
    },
  });

  const handleAssign = () => {
    if (role === 'superadmin') {
      setShowSuperadminConfirm(true);
      return;
    }
    mutate();
  };

  return (
    <Modal
      onClose={onClose}
      title="Assign to Tenant"
      subtitle={user.email}
      footer={
        <>
          <button type="button" onClick={onClose} className={btnSecondary}>
            Cancel
          </button>
          <button onClick={handleAssign} disabled={isPending || !tenantId} className={btnPrimary}>
            {isPending ? 'Assigning...' : 'Assign'}
          </button>
        </>
      }
    >
      <FormError message={errorMessage} className="mb-4" />

      <div className="space-y-4">
        <Select label="Tenant" value={tenantId} onChange={(e) => setTenantId(e.target.value)}>
          {tenants.map((t) => (
            <option key={t.id} value={t.id} style={{ background: 'rgb(var(--surface-page))' }}>
              {t.name}
            </option>
          ))}
        </Select>
        <Select label="Role" value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="user" style={{ background: 'rgb(var(--surface-page))' }}>User</option>
          <option value="admin" style={{ background: 'rgb(var(--surface-page))' }}>Admin</option>
          <option value="owner" style={{ background: 'rgb(var(--surface-page))' }}>Owner</option>
          <option value="superadmin" style={{ background: 'rgb(var(--surface-page))' }}>Super Admin</option>
        </Select>
      </div>

      {showSuperadminConfirm && (
        <ConfirmSuperadminModal
          email={user.email}
          isPending={isPending}
          onConfirm={() => { setShowSuperadminConfirm(false); mutate(); }}
          onCancel={() => setShowSuperadminConfirm(false)}
        />
      )}
    </Modal>
  );
}
