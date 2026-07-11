import { Trans, useTranslation } from 'react-i18next';

interface MagicLinkFormProps {
  email: string;
  isLoading: boolean;
  magicSent: boolean;
  onEmailChange: (value: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  onReset: () => void;
  inputClass: string;
}

export function MagicLinkForm({
  email,
  isLoading,
  magicSent,
  onEmailChange,
  onSubmit,
  onReset,
  inputClass,
}: MagicLinkFormProps) {
  const { t } = useTranslation('auth');
  if (magicSent) {
    return (
      <div className="text-center py-4">
        <div className="w-12 h-12 rounded-full bg-green-900/30 border border-green-800 flex items-center justify-center mx-auto mb-3">
          <svg className="w-6 h-6 text-green-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
          </svg>
        </div>
        <p className="text-sm font-medium text-content-primary mb-1">{t('magic.sentTitle')}</p>
        <p className="text-sm text-content-muted">
          <Trans
            i18nKey="magic.sentBody"
            ns="auth"
            values={{ email }}
            components={{ strong: <span className="font-medium text-content-primary" /> }}
          />
        </p>
        <button
          type="button"
          onClick={onReset}
          className="mt-4 text-sm text-brand hover:text-content-muted"
        >
          {t('magic.tryAnother')}
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div>
        <label htmlFor="magic-email" className="block text-sm font-medium text-content-secondary mb-1">
          {t('magic.workEmail')}
        </label>
        <input
          id="magic-email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => onEmailChange(e.target.value)}
          placeholder={t('magic.emailPlaceholder')}
          className={inputClass}
        />
      </div>
      <p className="text-xs text-content-faint">{t('magic.hint')}</p>
      <button
        type="submit"
        disabled={isLoading}
        className="w-full bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white font-semibold py-2.5 rounded-lg text-sm transition-colors"
      >
        {isLoading ? t('magic.submitting') : t('magic.submit')}
      </button>
    </form>
  );
}
