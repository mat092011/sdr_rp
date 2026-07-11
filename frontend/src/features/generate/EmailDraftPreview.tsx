import { useTranslation } from 'react-i18next';
import { useCopyToClipboard } from '../../hooks/useCopyToClipboard';
import { cardClass } from '../../lib/styles';

interface Props {
  content: string;
}

const HEADER_STYLE = {
  background: 'rgb(var(--surface-page) / 0.5)',
  borderBottom: '1px solid rgb(var(--brand-rgb) / 0.12)',
};

const BTN_STYLE = {
  background: 'rgb(var(--brand-rgb) / 0.08)',
  border: '1px solid rgb(var(--brand-rgb) / 0.2)',
  color: 'rgb(var(--text-muted))',
};

function CopyButton({ text }: { text: string }) {
  const { t } = useTranslation('generate');
  const [copied, copy] = useCopyToClipboard();

  return (
    <button
      onClick={() => void copy(text)}
      className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg transition-colors hover:text-content-primary"
      style={BTN_STYLE}
    >
      {copied ? (
        <>
          <svg className="w-3.5 h-3.5 text-green-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
          </svg>
          {t('preview.copied')}
        </>
      ) : (
        <>
          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
          </svg>
          {t('preview.copy')}
        </>
      )}
    </button>
  );
}

function GmailButton({ text }: { text: string }) {
  const { t } = useTranslation('generate');
  const gmailUrl = `https://mail.google.com/mail/?view=cm&body=${encodeURIComponent(text)}`;
  return (
    <a
      href={gmailUrl}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg transition-colors hover:text-content-primary"
      style={BTN_STYLE}
    >
      <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor">
        <path d="M20 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4l-8 5-8-5V6l8 5 8-5v2z" />
      </svg>
      {t('preview.openInGmail')}
    </a>
  );
}

export function EmailDraftPreview({ content }: Props) {
  const { t } = useTranslation('generate');
  return (
    <div className={`${cardClass} rounded-xl overflow-hidden`}>
      <div className="flex items-center justify-between px-4 py-3" style={HEADER_STYLE}>
        <span className="text-sm font-medium text-content-secondary">{t('preview.header')}</span>
        <div className="flex gap-2">
          <CopyButton text={content} />
          <GmailButton text={content} />
        </div>
      </div>
      <div className="p-4">
        <pre className="text-sm text-content-secondary whitespace-pre-wrap font-sans leading-relaxed">
          {content}
        </pre>
      </div>
    </div>
  );
}
