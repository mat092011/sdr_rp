import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { tenantApi } from '../../../api/gateway';
import { qk } from '../../../api/queryKeys';
import { useFormMutation } from '../../../hooks/useFormMutation';
import { Modal, TextInput, FormError, Button } from '../../../components/ui';
import type { Tenant } from '../../../types';

// Destructive confirm: the super-admin must type the tenant slug to enable
// deletion. All tenant data is permanently removed; members become unassigned.
export function DeleteTenantModal({ tenant, onClose }: { tenant: Tenant; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [confirmText, setConfirmText] = useState('');

  const { mutate, isPending, errorMessage } = useFormMutation({
    mutationFn: () => tenantApi.delete(tenant.id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: qk.tenants });
      void queryClient.invalidateQueries({ queryKey: qk.adminUsers });
      onClose();
    },
  });

  const canDelete = confirmText.trim() === tenant.slug;

  return (
    <Modal
      onClose={onClose}
      title="Delete Tenant"
      subtitle={tenant.name}
      zIndex={70}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} className="flex-1">Cancel</Button>
          {/* `dangerSolid` is the vocabulary's confirming click inside a destructive
              dialog — which is exactly this. It was hand-rolled from the same two
              tokens plus its own height and disabled treatment. */}
          <Button
            variant="dangerSolid"
            onClick={() => mutate()}
            disabled={!canDelete || isPending}
            className="flex-1"
          >
            {isPending ? 'Deleting...' : 'Delete Tenant'}
          </Button>
        </>
      }
    >
      <FormError message={errorMessage} className="mb-4" />

      <div className="space-y-4">
        <div className="rounded-lg border border-danger-border bg-danger-surface p-4 text-sm text-danger-on">
          <p className="font-semibold mb-1">This action is permanent.</p>
          <p>
            All of this tenant's data — campaigns, research, usage, reports and AI keys — will be
            deleted. Its users are <span className="font-semibold">not</span> deleted: they become
            unassigned and can be re-assigned to another tenant later.
          </p>
        </div>

        <div>
          <TextInput
            label={`Type "${tenant.slug}" to confirm`}
            type="text"
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder={tenant.slug}
            className="font-mono"
          />
        </div>

      </div>
    </Modal>
  );
}
