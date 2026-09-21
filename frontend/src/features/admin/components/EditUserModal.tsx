import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { tenantApi, userApi } from '../../../api/gateway';
import { qk } from '../../../api/queryKeys';
import { STATIC_QUERY } from '../../../api/queryDefaults';
import { useFormMutation } from '../../../hooks/useFormMutation';
import { Modal, TextInput, Select, FormError } from '../../../components/ui';
import { btnPrimary, btnSecondary, inputClass } from '../../../lib/styles';
import type { User } from '../../../types';
import { ConfirmSuperadminModal } from './ConfirmSuperadminModal';

export function EditUserModal({ user, tenantId, onClose }: { user: User; tenantId: string; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [fullName, setFullName] = useState(user.fullName ?? '');
  const [role, setRole] = useState(user.role);
  const [isActive, setIsActive] = useState(user.isActive);
  const [aboutMe, setAboutMe] = useState('');
  const [showSuperadminConfirm, setShowSuperadminConfirm] = useState(false);

  // A user cannot change their own role or deactivate themselves (enforced server-side too).
  const { data: me } = useQuery({ queryKey: qk.me, queryFn: () => userApi.getMe(), ...STATIC_QUERY });
  const isSelf = user.id === me?.id;

  // Granting superadmin to a user who isn't one requires the type-email confirm.
  const needsSuperadminConfirm = !isSelf && role === 'superadmin' && user.role !== 'superadmin';

  const { mutate, isPending, errorMessage } = useFormMutation({
    mutationFn: () =>
      tenantApi.updateUser(tenantId, user.id, {
        fullName: fullName.trim() || undefined,
        role: isSelf ? undefined : role,
        isActive: isSelf ? undefined : isActive,
        aboutMe: aboutMe.trim() || null,
        confirmSuperadmin: !isSelf && role === 'superadmin' ? true : undefined,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: qk.tenantUsers(tenantId) });
      void queryClient.invalidateQueries({ queryKey: qk.adminUsers });
      onClose();
    },
  });

  const handleSave = () => {
    if (needsSuperadminConfirm) {
      setShowSuperadminConfirm(true);
      return;
    }
    mutate();
  };

  return (
    <Modal onClose={onClose} title="Edit User" subtitle={user.email} zIndex={70}>
      <FormError message={errorMessage} className="mb-4" />

      <div className="space-y-4">
        <TextInput label="Full name" type="text" value={fullName} onChange={(e) => setFullName(e.target.value)} />
        <div>
          <label className="block text-sm font-medium text-content-muted mb-1">Email</label>
          <input type="text" value={user.email} disabled className={`w-full ${inputClass} opacity-50 cursor-not-allowed`} />
          <p className="text-xs text-content-muted/70 mt-1">Email addresses cannot be changed here.</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Select label="Role" value={role} disabled={isSelf} onChange={(e) => setRole(e.target.value as User['role'])}>
            <option value="user" style={{ background: 'rgb(var(--surface-page))' }}>User</option>
            <option value="admin" style={{ background: 'rgb(var(--surface-page))' }}>Admin</option>
            <option value="owner" style={{ background: 'rgb(var(--surface-page))' }}>Owner</option>
            <option value="superadmin" style={{ background: 'rgb(var(--surface-page))' }}>Super Admin</option>
          </Select>
          <div className="flex flex-col justify-between">
            <label className="block text-sm font-medium text-content-muted mb-1">Status</label>
            <button
              type="button"
              disabled={isSelf}
              onClick={() => setIsActive((v) => !v)}
              className="flex items-center gap-2 px-3 py-2 rounded-lg border text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              style={
                isActive
                  ? { background: 'rgb(var(--ok-rgb) / 0.12)', borderColor: 'rgb(var(--ok-rgb) / 0.3)', color: 'rgb(var(--ok-text))' }
                  : { background: 'rgb(var(--bad-rgb) / 0.12)', borderColor: 'rgb(var(--bad-rgb) / 0.3)', color: 'rgb(var(--bad-text))' }
              }
            >
              <span className="w-2 h-2 rounded-full" style={{ background: isActive ? 'var(--color-success)' : 'var(--color-danger)' }} />
              {isActive ? 'Active' : 'Inactive'}
            </button>
          </div>
        </div>
        {isSelf && (
          <p className="text-xs text-content-muted/70 -mt-2">You cannot change your own role or deactivate yourself.</p>
        )}
        <div>
          <label className="block text-sm font-medium text-content-muted mb-1">About me</label>
          <textarea
            rows={3}
            value={aboutMe}
            onChange={(e) => setAboutMe(e.target.value)}
            placeholder="User's bio / context (leave blank to keep existing)"
            className={`w-full ${inputClass} resize-none`}
          />
          <p className="text-xs text-content-muted/70 mt-1">Leave blank to keep current value. Enter text to overwrite.</p>
        </div>

        <div className="flex gap-3 pt-2">
          <button type="button" onClick={onClose} className={btnSecondary}>Cancel</button>
          <button onClick={handleSave} disabled={isPending} className={btnPrimary}>
            {isPending ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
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
