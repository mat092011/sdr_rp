import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useUiStore } from '../store/ui.store';
import { authClient } from '../lib/authClient';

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
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 backdrop-blur-sm">
      <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full mx-4 p-8">
        <div className="flex items-center justify-center w-12 h-12 rounded-full bg-red-100 mb-4 mx-auto">
          <svg className="w-6 h-6 text-red-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
          </svg>
        </div>

        <h2 className="text-xl font-bold text-gray-900 text-center mb-2">
          {t(`${variant}.title`)}
        </h2>
        <p className="text-gray-500 text-center mb-6 text-sm">
          {t(`${variant}.body`)}
        </p>

        <button
          onClick={handleSignOut}
          className="w-full px-4 py-2.5 text-sm font-medium text-white bg-brand-600 rounded-lg hover:bg-brand-700"
        >
          {t(`${variant}.signOut`)}
        </button>
      </div>
    </div>
  );
}
