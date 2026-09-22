import { BRAND } from '../../../i18n';

const PROMPTS_REPO_URL = 'https://github.com/mat092011/sdr_rp_prompts';

/**
 * Explains why the prompt views are read-only and shows which prompt release is live.
 *
 * The version matters operationally: prompts deploy independently of the app, so this is the only
 * place in the UI that answers "did my prompt change actually ship?".
 */
export function PromptsRepoNotice({ promptsVersion }: { promptsVersion?: string }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-brand/15 bg-surface-input/40 px-3 py-2 text-xs">
      <span className="text-content-muted">
        Prompts are managed in the {BRAND} prompts repository and deploy separately from the app.
      </span>
      {/* The arrow was part of the link text, so it was read out as part of the name. It is
          decoration for "this leaves the app", which the new-tab note now says in words. */}
      <a
        href={PROMPTS_REPO_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="font-medium text-brand-400 hover:text-brand-300 underline underline-offset-2"
      >
        Edit in sdr_rp_prompts
        <span aria-hidden="true"> →</span>
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
      {promptsVersion && (
        <span className="ml-auto rounded-full border border-brand/15 bg-surface-card px-2 py-0.5 font-mono text-[10px] text-content-faint">
          Prompts {promptsVersion}
        </span>
      )}
    </div>
  );
}
