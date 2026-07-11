import { useTranslation } from 'react-i18next';
import { useTenant } from '../contexts/TenantContext';

export function DemoBanner() {
  const { tenant, isDemo } = useTenant();
  const { t } = useTranslation();

  if (!isDemo) return null;

  const daysLeft = tenant?.demoExpiresAt
    ? Math.max(
        0,
        Math.ceil(
          (new Date(tenant.demoExpiresAt).getTime() - Date.now()) / (1000 * 60 * 60 * 24),
        ),
      )
    : null;

  const message = daysLeft !== null
    ? daysLeft > 0
      ? t('demo.expiresIn', { count: daysLeft })
      : t('demo.expired')
    : t('demo.limitedUsage');

  return (
    <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 flex items-center justify-between text-sm">
      <div className="flex items-center gap-2">
        <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-medium text-xs">
          {t('demo.modeLabel')}
        </span>
        <span className="text-amber-700">{message}</span>
      </div>
      <a
        href="mailto:sales@sdrplatform.com?subject=Upgrade%20from%20Demo"
        className="text-amber-800 font-semibold hover:underline"
      >
        {t('demo.upgrade')}
      </a>
    </div>
  );
}
