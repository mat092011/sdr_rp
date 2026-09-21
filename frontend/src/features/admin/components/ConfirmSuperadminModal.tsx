import { useState } from 'react';
import { Modal, TextInput } from '../../../components/ui';
import { btnSecondary } from '../../../lib/styles';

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
    <Modal onClose={onCancel} title="Grant Super Admin" subtitle={email} zIndex={70}>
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

        <div className="flex gap-3 pt-2">
          <button type="button" onClick={onCancel} className={btnSecondary}>Cancel</button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={!canGrant || isPending}
            className="flex-1 px-4 py-2 rounded-lg text-sm font-medium bg-danger-solid text-danger-on-solid hover:brightness-110 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isPending ? 'Granting...' : 'Grant Super Admin'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
