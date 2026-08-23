import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useUiStore } from '../store/ui.store';
import { Modal } from './ui';

/**
 * Shown when a demo tenant hits a feature limit.
 *
 * Rebuilt onto `Modal` in Phase 2 rather than only recoloured. It was one more
 * hand-rolled `fixed inset-0` overlay with a click-outside handler and no focus
 * management — and its palette was baked light-mode literals (`bg-white`,
 * `text-gray-900`, `bg-gray-50`), so on the dark theme this modal rendered as a
 * white card with dark text over a dark app. It is chrome, it is a dialog, and
 * this is the phase that owns both.
 */
export function UpgradeModal() {
  const { t } = useTranslation('common');
  const { isUpgradeModalOpen, upgradeModalMessage, closeUpgradeModal } = useUiStore();

  if (!isUpgradeModalOpen) return null;

  const perks = [
    t('upgradeModal.perks.emails'),
    t('upgradeModal.perks.research'),
    t('upgradeModal.perks.calls'),
    t('upgradeModal.perks.support'),
  ];

  return (
    <Modal
      onClose={closeUpgradeModal}
      footer={
        <>
          <button
            onClick={closeUpgradeModal}
            className="flex-1 rounded-control border border-brand-border px-4 py-2 text-label font-medium text-content-secondary transition-colors hover:bg-brand-surface hover:text-content-primary"
          >
            {t('upgradeModal.maybeLater')}
          </button>
          {/* The application form, not a mailto: plans are agreed on a call, and the
              address this used to point at is not one anybody reads. */}
          <Link
            to="/contact"
            onClick={closeUpgradeModal}
            className="flex-1 rounded-control bg-brand-600 px-4 py-2 text-center text-label font-medium text-white hover:bg-brand-700"
          >
            {t('upgradeModal.contactSales')}
          </Link>
        </>
      }
    >
      <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-pill bg-warning-surface">
        <svg className="size-6 text-warning-on" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
        </svg>
      </div>

      <h2 className="mb-2 text-center text-heading font-bold text-content-primary">
        {t('upgradeModal.title')}
      </h2>
      <p className="mb-6 text-center text-label text-content-secondary">
        {upgradeModalMessage ?? t('upgradeModal.defaultMessage')}
      </p>

      <div className="rounded-card bg-surface-input p-4">
        <ul className="space-y-2 text-label text-content-secondary">
          {perks.map((perk) => (
            <li key={perk} className="flex items-center gap-2">
              <svg className="size-4 shrink-0 text-success" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
              {perk}
            </li>
          ))}
        </ul>
      </div>
    </Modal>
  );
}
