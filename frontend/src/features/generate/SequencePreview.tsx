import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { SequenceEmail, SequenceEmailType } from '../../types';
import { Card } from '../../components/ui';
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
  const [handoffCopied, setHandoffCopied] = useState(false);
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
    await navigator.clipboard.writeText(text);
    setCopiedIdx(email.email);
    setTimeout(() => setCopiedIdx(null), 1500);
  };

  const handleCopyHandoff = async () => {
    if (!outreachImportUrl) return;
    try {
      await navigator.clipboard.writeText(outreachImportUrl);
      setExportError(null);
      setHandoffCopied(true);
      setTimeout(() => setHandoffCopied(false), 1500);
    } catch {
      setExportError(t('sequencePreview.copyHandoffFailed'));
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-content-primary">
            {t('sequencePreview.header', { count: sequence.length })}
          </h2>
          {prospect.email && (
            <p className="text-xs text-content-muted mt-1">
              {t('sequencePreview.outreachContact', { email: prospect.email })}
            </p>
          )}
        </div>
        {outreachImportUrl ? (
          <div className="flex flex-col sm:flex-row gap-2">
            <a
              href={outreachImportUrl}
              className="text-sm font-semibold px-4 py-2 rounded-xl text-white text-center"
              style={{ background: 'var(--brand-gradient)' }}
            >
              {t('sequencePreview.preloadOutreach')}
            </a>
            <button
              type="button"
              onClick={handleCopyHandoff}
              className="text-sm font-semibold px-4 py-2 rounded-xl text-center"
              style={{
                background: 'rgb(var(--brand-rgb) / 0.1)',
                border: '1px solid rgb(var(--brand-rgb) / 0.25)',
                color: 'rgb(var(--text-muted))',
              }}
            >
              {handoffCopied
                ? t('sequencePreview.handoffCopied')
                : t('sequencePreview.copyHandoff')}
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setExportError(t('sequencePreview.outreachNeedsEmail'))}
            className="text-sm font-semibold px-4 py-2 rounded-xl text-white"
            style={{ background: 'var(--brand-gradient)' }}
          >
            {t('sequencePreview.preloadOutreach')}
          </button>
        )}
      </div>
      {exportError && (
        <p
          className="text-sm rounded-xl px-4 py-3 text-amber-200"
          style={{
            background: 'rgb(var(--warn-rgb) / 0.1)',
            border: '1px solid rgb(var(--warn-rgb) / 0.3)',
          }}
        >
          {exportError}
        </p>
      )}
      <div className="space-y-3">
        {sequence.map((email) => (
          <Card key={email.email} className="rounded-2xl p-5">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <span
                  className="text-xs font-semibold px-2 py-0.5 rounded-full"
                  style={{ background: 'rgb(var(--brand-600-rgb) / 0.3)', color: 'rgb(var(--text-muted))' }}
                >
                  {t('sequencePreview.emailLabel', { index: email.email })}
                </span>
                <span className="text-xs text-brand">
                  {t(TYPE_KEY_MAP[email.type])}
                </span>
                <span className="text-xs text-content-faint">
                  · {t('sequencePreview.sendDay', { day: email.sendDay })}
                </span>
              </div>
              <button
                type="button"
                onClick={() => handleCopy(email)}
                className="text-xs px-2.5 py-1 rounded-lg transition-colors"
                style={{
                  background: 'rgb(var(--brand-rgb) / 0.1)',
                  border: '1px solid rgb(var(--brand-rgb) / 0.25)',
                  color: 'rgb(var(--text-muted))',
                }}
              >
                {copiedIdx === email.email ? t('sequencePreview.copied') : t('sequencePreview.copy')}
              </button>
            </div>
            <p className="text-sm font-semibold text-content-primary mb-2">{email.subject}</p>
            <pre className="text-sm text-content-secondary whitespace-pre-wrap font-sans leading-relaxed">
              {email.body}
            </pre>
          </Card>
        ))}
      </div>
    </div>
  );
}
