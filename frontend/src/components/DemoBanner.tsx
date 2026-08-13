import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useTenant } from '../contexts/TenantContext';

export const DEMO_BANNER_HEIGHT = 36;

export function DemoBanner() {
  const { t } = useTranslation('common');
  const { tenant, isDemo } = useTenant();

  if (!isDemo) return null;

  const daysLeft = tenant?.demoExpiresAt
    ? Math.max(
        0,
        Math.ceil(
          (new Date(tenant.demoExpiresAt).getTime() - Date.now()) / (1000 * 60 * 60 * 24),
        ),
      )
    : null;

  const expiryText =
    daysLeft !== null
      ? daysLeft > 0
        ? t('demoBanner.expiresIn', { count: daysLeft })
        : t('demoBanner.expired')
      : t('demoBanner.limited');

  return (
    <div
      className="bg-amber-50 border-b border-amber-200 px-4 flex items-center justify-between text-sm"
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        zIndex: 101,
        height: DEMO_BANNER_HEIGHT,
      }}
    >
      <div className="flex items-center gap-2">
        <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-medium text-xs">
          {t('demoBanner.badge')}
        </span>
        <span className="text-amber-700">{expiryText}</span>
      </div>
      {/* The application form, not a mailto: upgrading means agreeing a price on a
          call now, and the address this pointed at was never a real mailbox. */}
      <Link
        to="/contact"
        className="text-amber-800 font-semibold hover:underline"
      >
        {t('demoBanner.upgrade')}
      </Link>
    </div>
  );
}
