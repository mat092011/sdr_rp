import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { tenantApi } from '../../../api/gateway';
import { qk } from '../../../api/queryKeys';
import { useFormMutation } from '../../../hooks/useFormMutation';
import { Button, Modal, TextInput, Select, FormError } from '../../../components/ui';
import { assignableRoles } from '../../../lib/roles';
import type { UserRole } from '../../../types';

/**
 * Invite a member to the workspace.
 *
 * Every string here was English — title, labels, placeholders, both buttons — on the team admin's
 * one form, in a product that ships in four locales, and the role list printed the raw ids. It also
 * leaned on `required`, which hands the error message to the browser in the browser's language; the
 * send button waits for both fields instead, which is the house rule the auth screens set.
 */
export function InviteModal({
  tenantId,
  callerRole,
  onClose,
}: {
  tenantId: string;
  callerRole: UserRole | null;
  onClose: () => void;
}) {
  const { t } = useTranslation(['admin', 'common']);
  const queryClient = useQueryClient();
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState('user');

  const roles = assignableRoles(callerRole);
  const canSend = fullName.trim().length > 0 && email.trim().length > 0;

  const { mutate, isPending, errorMessage } = useFormMutation({
    mutationFn: () => tenantApi.inviteUser(tenantId, { email: email.trim(), fullName: fullName.trim(), role }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: qk.tenantUsers(tenantId) });
      onClose();
    },
  });

  return (
    <Modal onClose={onClose} title={t('tenantAdmin.invite.title')} zIndex={50}>
      <FormError message={errorMessage} className="mb-4" />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (canSend) mutate();
        }}
        className="space-y-4"
        noValidate
      >
        <TextInput
          label={t('tenantAdmin.invite.fullName')}
          type="text"
          autoComplete="off"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          placeholder={t('tenantAdmin.invite.fullNamePlaceholder')}
        />
        <TextInput
          label={t('tenantAdmin.invite.email')}
          type="email"
          inputMode="email"
          autoComplete="off"
          spellCheck={false}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder={t('tenantAdmin.invite.emailPlaceholder')}
          hint={t('tenantAdmin.invite.hint')}
        />
        <Select label={t('tenantAdmin.invite.role')} value={role} onChange={(e) => setRole(e.target.value)}>
          {roles.map((r) => (
            <option key={r} value={r}>
              {t(`common:roles.${r}`, { defaultValue: r })}
            </option>
          ))}
        </Select>
        <div className="flex gap-3 pt-2">
          <Button variant="secondary" className="flex-1" onClick={onClose}>
            {t('tenantAdmin.invite.cancel')}
          </Button>
          <Button type="submit" className="flex-1" disabled={isPending || !canSend} aria-busy={isPending}>
            {isPending ? t('tenantAdmin.invite.sending') : t('tenantAdmin.invite.send')}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
