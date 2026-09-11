import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useUiStore } from '../store/ui.store';
import { authClient } from '../lib/authClient';
import { Button } from './ui';

/**
 * The workspace is gone or switched off, so nothing else on screen can be used.
 *
 * It was the one full-screen surface still drawn in light-theme palette literals — `bg-white`,
 * `text-gray-900`, `bg-red-100` — so a dark-theme rep locked out of their workspace got a white slab
 * over a black page. It uses the surface and state tokens now, and is announced as the alert dialog
 * it behaves as.
 */
export function TenantInactiveScreen() {
  const { t } = useTranslation('common');
  const navigate = useNavigate();
  const { tenantInactive, setTenantInactive, tenantUnassigned, setTenantUnassigned } = useUiStore();

  if (!tenantInactive && !tenantUnassigned) return null;

  // The unassigned variant (tenant was deleted) takes precedence in its message.
  const variant = tenantUnassigned ? 'tenantUnassigned' : 'tenantInactive';

  const handleSignOut = async () => {
    await authClient.signOut();
    setTenantInactive(false);
    setTenantUnassigned(false);
    navigate('/login', { replace: true });
  };

  return (
    <div className="fixed inset-0 z-60 flex items-center justify-center bg-surface-page/80 backdrop-blur-xs">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="tenant-inactive-title"
        aria-describedby="tenant-inactive-body"
        className="mx-4 w-full max-w-md rounded-panel border border-brand-border bg-surface-card p-8 shadow-modal"
      >
        <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-pill border border-danger-border bg-danger-surface">
          <svg className="size-6 text-danger-on" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
          </svg>
        </div>

        <h2 id="tenant-inactive-title" className="mb-2 text-center text-heading font-semibold text-content-primary">
          {t(`${variant}.title`)}
        </h2>
        <p id="tenant-inactive-body" className="mb-6 text-center text-label text-content-secondary">
          {t(`${variant}.body`)}
        </p>

        <Button block autoFocus onClick={() => void handleSignOut()}>
          {t(`${variant}.signOut`)}
        </Button>
      </div>
    </div>
  );
}
