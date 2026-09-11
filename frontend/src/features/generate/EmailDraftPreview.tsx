import { useTranslation } from 'react-i18next';
import { useCopyToClipboard } from '../../hooks/useCopyToClipboard';
import { buttonClass } from '../../components/ui';
import { cardClass } from '../../lib/styles';

interface Props {
  content: string;
}

/**
 * The single-email draft: a header with the two ways out of the product, and the copy.
 *
 * The copied tick was `text-green-400`, a dark-theme palette value that sat at under 2:1 on the
 * light card; it follows the success token now. The confirmation is also announced — a button whose
 * label silently changes is invisible to a screen reader, and "Copied" is the whole point of pressing
 * it.
 */
function CopyButton({ text }: { text: string }) {
  const { t } = useTranslation('generate');
  const [copied, copy] = useCopyToClipboard();

  return (
    <button type="button" onClick={() => void copy(text)} className={buttonClass({ variant: 'secondary', size: 'sm' })}>
      {copied ? (
        <svg className="size-3.5 text-success-on" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
        </svg>
      ) : (
        <svg className="size-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
        </svg>
      )}
      <span aria-live="polite">{copied ? t('preview.copied') : t('preview.copy')}</span>
    </button>
  );
}

function GmailButton({ text }: { text: string }) {
  const { t } = useTranslation('generate');
  const gmailUrl = `https://mail.google.com/mail/?view=cm&body=${encodeURIComponent(text)}`;
  return (
    <a href={gmailUrl} target="_blank" rel="noopener noreferrer" className={buttonClass({ variant: 'secondary', size: 'sm' })}>
      <svg className="size-3.5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M20 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4l-8 5-8-5V6l8 5 8-5v2z" />
      </svg>
      {t('preview.openInGmail')}
    </a>
  );
}

export function EmailDraftPreview({ content }: Props) {
  const { t } = useTranslation('generate');
  return (
    <div className={`${cardClass} overflow-hidden rounded-panel`}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-brand-border bg-surface-page/50 px-4 py-3">
        <h2 className="text-label font-semibold text-content-primary">{t('preview.header')}</h2>
        <div className="flex flex-wrap gap-2">
          <CopyButton text={content} />
          <GmailButton text={content} />
        </div>
      </div>
      <div className="p-5">
        <p className="max-w-[70ch] whitespace-pre-wrap text-body leading-relaxed text-content-primary">{content}</p>
      </div>
    </div>
  );
}
