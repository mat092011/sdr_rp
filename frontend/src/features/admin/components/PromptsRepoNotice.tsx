import { useTranslation } from 'react-i18next';
import { BRAND } from '../../../i18n';

const PROMPTS_REPO_URL = 'https://github.com/mat092011/sdr_rp_prompts';

/**
 * Explains why the prompt views are read-only and shows which prompt release is live.
 *
 * The version matters operationally: prompts deploy independently of the app, so this is the only
 * place in the UI that answers "did my prompt change actually ship?".
 */
export function PromptsRepoNotice({ promptsVersion }: { promptsVersion?: string }) {
  const { t } = useTranslation('admin');

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-brand/15 bg-surface-input/40 px-3 py-2 text-xs">
      <span className="text-content-muted">{t('prompts.readOnly', { brand: BRAND })}</span>
      <a
        href={PROMPTS_REPO_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="font-medium text-brand-400 hover:text-brand-300 underline underline-offset-2"
      >
        {t('prompts.editInRepo')}
      </a>
      {promptsVersion && (
        <span className="ml-auto rounded-full border border-brand/15 bg-surface-card px-2 py-0.5 font-mono text-[10px] text-content-faint">
          {t('prompts.version', { version: promptsVersion })}
        </span>
      )}
    </div>
  );
}
