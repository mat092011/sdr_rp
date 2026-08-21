import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, FormError } from './ui';
import { btnPrimary, btnSecondary } from '../lib/styles';
import { useFormMutation } from '../hooks/useFormMutation';
import { problemReportsApi, type ProblemCategory } from '../api/gateway';

const CATEGORIES: ProblemCategory[] = ['technical', 'ai_behavior', 'visual', 'language'];

export function ProblemReportModal({
  screenshot,
  onClose,
}: {
  screenshot: Blob | null;
  onClose: () => void;
}) {
  const { t } = useTranslation('problemReports');
  const [category, setCategory] = useState<ProblemCategory>('technical');
  const [description, setDescription] = useState('');
  const [sent, setSent] = useState(false);

  const { mutate, isPending, errorMessage } = useFormMutation({
    mutationFn: () => {
      const form = new FormData();
      form.append('category', category);
      form.append('description', description.trim());
      form.append('pageUrl', window.location.pathname);
      form.append(
        'metadata',
        JSON.stringify({
          viewport: { w: window.innerWidth, h: window.innerHeight },
          locale: document.documentElement.lang || undefined,
          userAgent: navigator.userAgent,
        }),
      );
      if (screenshot) form.append('screenshot', screenshot, 'screenshot.jpg');
      return problemReportsApi.create(form);
    },
    onSuccess: () => {
      setSent(true);
      setTimeout(onClose, 1400);
    },
  });

  const canSend = description.trim().length > 0 && !isPending && !sent;

  return (
    <div data-screenshot-exclude="true">
      <Modal
        onClose={onClose}
        title={t('modal.title')}
        subtitle={t('modal.subtitle')}
        size="md"
        zIndex={70}
        footer={
          sent ? undefined : (
            <>
              <button type="button" className={btnSecondary} onClick={onClose} disabled={isPending}>
                {t('modal.cancel')}
              </button>
              <button type="button" className={btnPrimary} onClick={() => mutate()} disabled={!canSend}>
                {isPending ? t('modal.sending') : t('modal.send')}
              </button>
            </>
          )
        }
      >
        {sent ? (
          <p className="py-6 text-center text-sm text-content-secondary">{t('modal.success')}</p>
        ) : (
          <div className="space-y-4">
            <FormError message={errorMessage} />

            <fieldset>
              <legend className="block text-sm font-medium text-content-muted mb-2">
                {t('modal.categoryLabel')}
              </legend>
              <div className="space-y-2">
                {CATEGORIES.map((c) => (
                  <label
                    key={c}
                    className="flex items-center gap-2 cursor-pointer text-sm text-content-secondary"
                  >
                    <input
                      type="radio"
                      name="problem-category"
                      value={c}
                      checked={category === c}
                      onChange={() => setCategory(c)}
                      className="accent-brand-600"
                    />
                    <span>{t(`categories.${c}`)}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <div>
              <label
                htmlFor="problem-description"
                className="block text-sm font-medium text-content-muted mb-1"
              >
                {t('modal.descriptionLabel')}
              </label>
              <textarea
                id="problem-description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={2000}
                rows={4}
                autoFocus
                placeholder={t('modal.descriptionPlaceholder')}
                className="w-full bg-surface-input/70 border border-brand/30 text-content-primary rounded-lg px-3 py-2 text-sm placeholder-content-faint focus:outline-hidden focus:ring-2 focus:ring-brand-600 resize-none"
              />
            </div>

            <p className="text-xs text-content-faint">
              {screenshot ? t('modal.screenshotAttached') : t('modal.screenshotMissing')}
            </p>
          </div>
        )}
      </Modal>
    </div>
  );
}
