import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useUiStore } from '../store/ui.store';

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
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
      onClick={closeUpgradeModal}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl max-w-md w-full mx-4 p-8"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-center w-12 h-12 rounded-full bg-amber-100 mb-4 mx-auto">
          <svg className="w-6 h-6 text-amber-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
          </svg>
        </div>

        <h2 className="text-xl font-bold text-gray-900 text-center mb-2">{t('upgradeModal.title')}</h2>
        <p className="text-gray-500 text-center mb-6 text-sm">
          {upgradeModalMessage ?? t('upgradeModal.defaultMessage')}
        </p>

        <div className="bg-gray-50 rounded-xl p-4 mb-6">
          <ul className="space-y-2 text-sm text-gray-700">
            {perks.map((perk) => (
              <li key={perk} className="flex items-center gap-2">
                <svg className="w-4 h-4 text-green-500 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
                {perk}
              </li>
            ))}
          </ul>
        </div>

        <div className="flex gap-3">
          <button
            onClick={closeUpgradeModal}
            className="flex-1 px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50"
          >
            {t('upgradeModal.maybeLater')}
          </button>
          {/* The application form, not a mailto: plans are agreed on a call, and the
              address this used to point at is not one anybody reads. */}
          <Link
            to="/contact"
            onClick={closeUpgradeModal}
            className="flex-1 px-4 py-2 text-sm font-medium text-white bg-brand-600 rounded-lg hover:bg-brand-700 text-center"
          >
            {t('upgradeModal.contactSales')}
          </Link>
        </div>
      </div>
    </div>
  );
}
