import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { SequenceEmail, SequenceEmailType } from '../../types';
import { buttonClass, Card } from '../../components/ui';
import { buildOutreachImportUrl } from './outreach-import';

interface Props {
  sequence: SequenceEmail[];
  importId: string;
  prospect: {
    name: string;
    email: string;
    title: string;
    company: string;
  };
}

const TYPE_KEY_MAP: Record<SequenceEmailType, string> = {
  'Problem Email': 'sequencePreview.types.problem',
  'Bubble Up': 'sequencePreview.types.bubbleUp',
  'Make It Real': 'sequencePreview.types.makeItReal',
  'Second Problem': 'sequencePreview.types.secondProblem',
  'Breakup': 'sequencePreview.types.breakup',
};

export function SequencePreview({ sequence, importId, prospect }: Props) {
  const { t } = useTranslation('generate');
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const outreachImportUrl = prospect.email
    ? buildOutreachImportUrl({
        version: 1,
        source: 'neurobound',
        importId,
        prospect,
        sequence,
      })
    : null;

  const handleCopy = async (email: SequenceEmail) => {
    const text = `${email.subject}\n\n${email.body}`;
    // The clipboard API rejects outside a secure context and when permission is refused; an
    // unhandled rejection there left the button saying nothing at all.
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      return;
    }
    setCopiedIdx(email.email);
    setTimeout(() => setCopiedIdx(null), 1500);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <h2 className="text-heading font-semibold text-content-primary">
          {t('sequencePreview.header', { count: sequence.length })}
        </h2>
        {outreachImportUrl ? (
          <a href={outreachImportUrl} target="_blank" rel="noopener noreferrer" className={buttonClass()}>
            {t('sequencePreview.preloadOutreach')}
          </a>
        ) : (
          <button
            type="button"
            onClick={() => setExportError(t('sequencePreview.outreachNeedsEmail'))}
            className={buttonClass()}
          >
            {t('sequencePreview.preloadOutreach')}
          </button>
        )}
      </div>
      {exportError && (
        <p role="alert" className="rounded-card border border-warning-border bg-warning-surface px-4 py-3 text-label text-warning-on">
          {exportError}
        </p>
      )}
      <div className="space-y-3">
        {sequence.map((email) => (
          <Card key={email.email} className="rounded-panel p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="rounded-pill bg-brand-surface px-2 py-0.5 text-caption font-semibold text-brand-on tabular-nums">
                  {t('sequencePreview.emailLabel', { index: email.email })}
                </span>
                <span className="text-caption font-medium text-content-secondary">
                  {t(TYPE_KEY_MAP[email.type])}
                </span>
                <span className="text-caption text-content-muted">
                  · {t('sequencePreview.sendDay', { day: email.sendDay })}
                </span>
              </div>
              <button
                type="button"
                onClick={() => handleCopy(email)}
                className={buttonClass({ variant: 'secondary', size: 'sm' })}
                aria-live="polite"
              >
                {copiedIdx === email.email ? t('sequencePreview.copied') : t('sequencePreview.copy')}
              </button>
            </div>
            <h3 className="mb-2 text-body font-semibold text-content-primary">{email.subject}</h3>
            <p className="max-w-[70ch] whitespace-pre-wrap text-body leading-relaxed text-content-secondary">{email.body}</p>
          </Card>
        ))}
      </div>
    </div>
  );
}
