import { useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useUiStore } from '../store/ui.store';
import { useLocale } from '../contexts/LocaleContext';
import { demoApi, type LeadTeamSize } from '../api/gateway';
import { buttonClass, Modal, Select, TextInput } from './ui';

const TEAM_SIZES: LeadTeamSize[] = ['1-10', '11-50', '51-200', '200+'];

/**
 * The end of a self-serve demo.
 *
 * Deliberately not an extension of `UpgradeModal`. That one serves the bespoke
 * pilot tenants: its message is "you have hit today's limit" and its second button
 * says "maybe later", both of which are true there because the limit resets at
 * midnight. Here the allowance is for life and the only way forward is a
 * conversation — so the form is in the modal rather than behind a link.
 *
 * A `<Link to="/contact">` would navigate out of the app onto a marketing route,
 * unmounting the whole shell and losing the call the person was in the middle of.
 */
export function DemoQuotaModal() {
  const { t } = useTranslation('demo');
  const { language } = useLocale();
  const { demoQuota, closeDemoQuotaModal } = useUiStore();

  const [teamSize, setTeamSize] = useState<LeadTeamSize>('11-50');
  const [message, setMessage] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () =>
      demoApi.contactSales({
        teamSize,
        message: message.trim(),
        phone: phone.trim() || undefined,
        locale: language,
      }),
  });

  if (!demoQuota) return null;

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (mutation.isPending) return;
    if (message.trim().length < 10) {
      setError(t('quotaModal.errors.message'));
      return;
    }
    setError(null);
    mutation.mutate();
  };

  if (mutation.isSuccess) {
    return (
      <Modal
        onClose={closeDemoQuotaModal}
        footer={
          <button
            type="button"
            onClick={closeDemoQuotaModal}
            className={buttonClass({ className: 'flex-1' })}
          >
            {t('quotaModal.close')}
          </button>
        }
      >
        <div role="status">
          <h2 className="mb-2 text-center text-heading font-bold text-content-primary">
            {t('quotaModal.success.title')}
          </h2>
          <p className="text-center text-label text-content-secondary">
            {t('quotaModal.success.body')}
          </p>
        </div>
      </Modal>
    );
  }

  return (
    <Modal onClose={closeDemoQuotaModal}>
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        <div>
          <h2 className="mb-2 text-center text-heading font-bold text-content-primary">
            {t('quotaModal.title')}
          </h2>
          <p className="text-center text-label text-content-secondary">
            {t('quotaModal.body', {
              limit: demoQuota.limit,
              feature: t(`quotaModal.features.${demoQuota.feature}`),
            })}
          </p>
        </div>

        {/* Name, email and company are not asked for: the gateway takes them from
            the session, so a copy in this form would be a second, less trustworthy
            source of the same three facts. */}
        <Select
          label={t('quotaModal.fields.teamSize')}
          value={teamSize}
          onChange={(e) => setTeamSize(e.target.value as LeadTeamSize)}
        >
          {TEAM_SIZES.map((size) => (
            <option key={size} value={size}>
              {t(`quotaModal.teamSizes.${size}`)}
            </option>
          ))}
        </Select>

        <TextInput
          label={t('quotaModal.fields.phone')}
          type="tel"
          autoComplete="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
        />

        <div>
          <label
            htmlFor="demo-quota-message"
            className="mb-1.5 block text-label font-medium text-content-secondary"
          >
            {t('quotaModal.fields.message')}
          </label>
          <textarea
            id="demo-quota-message"
            rows={4}
            value={message}
            onChange={(e) => {
              setMessage(e.target.value);
              setError(null);
            }}
            className="w-full resize-y rounded-card border border-border-default bg-surface-input px-3 py-2 text-label text-content-primary"
            {...(error
              ? { 'aria-invalid': true as const, 'aria-describedby': 'demo-quota-message-error' }
              : {})}
          />
          {error && (
            <p id="demo-quota-message-error" role="alert" className="mt-1.5 text-caption text-danger-on">
              {error}
            </p>
          )}
        </div>

        {mutation.isError && (
          <p role="alert" className="text-caption text-danger-on">
            {t('quotaModal.errors.submit')}
          </p>
        )}

        <div className="flex gap-3">
          <button
            type="button"
            onClick={closeDemoQuotaModal}
            className={buttonClass({ variant: 'secondary', className: 'flex-1' })}
          >
            {t('quotaModal.close')}
          </button>
          <button
            type="submit"
            disabled={mutation.isPending}
            className={buttonClass({ className: 'flex-1' })}
          >
            {mutation.isPending ? t('quotaModal.submitting') : t('quotaModal.submit')}
          </button>
        </div>
      </form>
    </Modal>
  );
}
