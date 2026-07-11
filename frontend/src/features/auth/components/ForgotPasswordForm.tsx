import { useTranslation } from 'react-i18next';

interface ForgotPasswordFormProps {
  email: string;
  isLoading: boolean;
  resetSent: boolean;
  onEmailChange: (value: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  onReset: () => void;
  inputClass: string;
}

export function ForgotPasswordForm({
  email,
  isLoading,
  resetSent,
  onEmailChange,
  onSubmit,
  onReset,
  inputClass,
}: ForgotPasswordFormProps) {
  const { t } = useTranslation();

  if (resetSent) {
    return (
      <div className="text-center py-4">
        <div className="w-12 h-12 rounded-full bg-green-900/30 border border-green-800 flex items-center justify-center mx-auto mb-3">
          <svg className="w-6 h-6 text-green-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
          </svg>
        </div>
        <p className="text-sm font-medium text-white mb-1">{t('auth.checkInbox')}</p>
        <p className="text-sm text-gray-400">
          {t('auth.sentReset')} <span className="font-medium text-gray-200">{email}</span>
        </p>
        <button
          type="button"
          onClick={onReset}
          className="mt-4 text-sm text-brand-400 hover:text-brand-300"
        >
          {t('auth.useDifferentEmail')}
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div>
        <label htmlFor="reset-email" className="block text-sm font-medium text-gray-300 mb-1">
          {t('auth.workEmail')}
        </label>
        <input
          id="reset-email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => onEmailChange(e.target.value)}
          placeholder={t('auth.emailPlaceholder')}
          className={inputClass}
        />
      </div>
      <p className="text-xs text-gray-500">{t('auth.resetNote')}</p>
      <button
        type="submit"
        disabled={isLoading}
        className="w-full bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white font-semibold py-2.5 rounded-lg text-sm transition-colors"
      >
        {isLoading ? t('auth.sendingReset') : t('auth.sendResetLink')}
      </button>
    </form>
  );
}
