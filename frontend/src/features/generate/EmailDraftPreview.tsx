import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { EmailFramework } from '../../types';

interface Props {
  content: string;
  framework: EmailFramework;
}

const CARD_STYLE = {
  background: 'rgba(8, 16, 48, 0.6)',
  border: '1px solid rgba(77, 120, 255, 0.15)',
  backdropFilter: 'blur(16px)',
  WebkitBackdropFilter: 'blur(16px)',
};

const HEADER_STYLE = {
  background: 'rgba(3, 11, 26, 0.5)',
  borderBottom: '1px solid rgba(77, 120, 255, 0.12)',
};

const BTN_STYLE = {
  background: 'rgba(77, 120, 255, 0.08)',
  border: '1px solid rgba(77, 120, 255, 0.2)',
  color: '#85a8ff',
};

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const { t } = useTranslation();

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // fallback
    }
  };

  return (
    <button
      onClick={handleCopy}
      className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg transition-colors hover:text-[#f0f4ff]"
      style={BTN_STYLE}
    >
      {copied ? (
        <>
          <svg className="w-3.5 h-3.5 text-green-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
          </svg>
          {t('generate.copied')}
        </>
      ) : (
        <>
          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
          </svg>
          {t('generate.copy')}
        </>
      )}
    </button>
  );
}

function GmailButton({ text }: { text: string }) {
  const { t } = useTranslation();
  const gmailUrl = `https://mail.google.com/mail/?view=cm&body=${encodeURIComponent(text)}`;
  return (
    <a
      href={gmailUrl}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg transition-colors hover:text-[#f0f4ff]"
      style={BTN_STYLE}
    >
      <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor">
        <path d="M20 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4l-8 5-8-5V6l8 5 8-5v2z" />
      </svg>
      {t('generate.openInGmail')}
    </a>
  );
}

function parseSequence(content: string): string[] {
  const numbered = content
    .split(/(?=(?:Email\s+\d+|Touch\s+\d+|\d+\.)\s*[\r\n:])/i)
    .filter((s) => /^(?:Email\s+\d+|Touch\s+\d+|\d+\.)/i.test(s.trimStart()));
  if (numbered.length >= 2) return numbered;

  const paragraphs = content.split(/\n{2,}/).filter(Boolean);
  if (paragraphs.length >= 5) {
    const chunkSize = Math.ceil(paragraphs.length / 5);
    return Array.from({ length: 5 }, (_, i) =>
      paragraphs.slice(i * chunkSize, (i + 1) * chunkSize).join('\n\n'),
    ).filter(Boolean);
  }

  return [content];
}

function SingleEmail({ content }: { content: string }) {
  const { t } = useTranslation();
  return (
    <div className="rounded-xl overflow-hidden" style={CARD_STYLE}>
      <div className="flex items-center justify-between px-4 py-3" style={HEADER_STYLE}>
        <span className="text-sm font-medium text-[#b9cdff]">{t('generate.generatedEmail')}</span>
        <div className="flex gap-2">
          <CopyButton text={content} />
          <GmailButton text={content} />
        </div>
      </div>
      <div className="p-4">
        <pre className="text-sm text-[#b9cdff] whitespace-pre-wrap font-sans leading-relaxed">
          {content}
        </pre>
      </div>
    </div>
  );
}

function SequenceEmail({ index, content }: { index: number; content: string }) {
  const [isExpanded, setIsExpanded] = useState(index === 0);
  const { t } = useTranslation();

  return (
    <div className="rounded-xl overflow-hidden" style={CARD_STYLE}>
      <button
        type="button"
        onClick={() => setIsExpanded((v) => !v)}
        className="w-full flex items-center justify-between px-4 py-3 transition-colors hover:bg-[rgba(77,120,255,0.05)]"
        style={HEADER_STYLE}
      >
        <div className="flex items-center gap-3">
          <span
            className="inline-flex items-center justify-center w-6 h-6 rounded-full text-white text-xs font-bold flex-shrink-0"
            style={{ background: 'linear-gradient(135deg, #0033e6, #00b4ff)' }}
          >
            {index + 1}
          </span>
          <span className="text-sm font-medium text-[#b9cdff]">{t('generate.touch', { index: index + 1 })}</span>
        </div>
        <svg
          className={`w-4 h-4 text-[#4d78ff] transition-transform ${isExpanded ? 'rotate-180' : ''}`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {isExpanded && (
        <>
          <div
            className="flex items-center justify-end gap-2 px-4 py-2"
            style={{ borderBottom: '1px solid rgba(77, 120, 255, 0.1)' }}
          >
            <CopyButton text={content} />
            <GmailButton text={content} />
          </div>
          <div className="p-4">
            <pre className="text-sm text-[#b9cdff] whitespace-pre-wrap font-sans leading-relaxed">
              {content}
            </pre>
          </div>
        </>
      )}
    </div>
  );
}

export function EmailDraftPreview({ content, framework }: Props) {
  return <EmailDraftInner content={content} framework={framework} />;
}

function EmailDraftInner({ content, framework }: Props) {
  const { t } = useTranslation();
  if (framework === 'D') {
    const emails = parseSequence(content);
    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-sm font-semibold text-[#f0f4ff]">
            {t('generate.fiveTouchSequence', { count: emails.length })}
          </h3>
          <CopyButton text={content} />
        </div>
        {emails.map((email, i) => (
          <SequenceEmail key={i} index={i} content={email} />
        ))}
      </div>
    );
  }

  return <SingleEmail content={content} />;
}
