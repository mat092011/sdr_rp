import { useState } from 'react';
import { Modal, TextInput, Button } from '../../../components/ui';

// Double-check safeguard for granting super-admin. The actor must type the
// target user's email to enable the grant, preventing accidental promotions.
export function ConfirmSuperadminModal({
  email,
  isPending = false,
  onConfirm,
  onCancel,
}: {
  email: string;
  isPending?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const [confirmText, setConfirmText] = useState('');
  const canGrant = confirmText.trim().toLowerCase() === email.trim().toLowerCase();

  return (
    <Modal
      onClose={onCancel}
      title="Grant Super Admin"
      subtitle={email}
      zIndex={70}
      footer={
        <>
          <Button variant="secondary" onClick={onCancel} className="flex-1">Cancel</Button>
          <Button
            variant="dangerSolid"
            onClick={onConfirm}
            disabled={!canGrant || isPending}
            className="flex-1"
          >
            {isPending ? 'Granting...' : 'Grant Super Admin'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="rounded-lg border border-danger-border bg-danger-surface p-4 text-sm text-danger-on">
          <p className="font-semibold mb-1">This grants full platform access.</p>
          <p>
            A super admin can manage every tenant, user and setting across the entire
            platform. Only grant this to someone you fully trust.
          </p>
        </div>

        <TextInput
          label={`Type "${email}" to confirm`}
          type="text"
          value={confirmText}
          onChange={(e) => setConfirmText(e.target.value)}
          placeholder={email}
          className="font-mono"
        />

      </div>
    </Modal>
  );
}
