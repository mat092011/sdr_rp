import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { SequenceEmail, SequenceEmailType } from '../../types';

interface Props {
  sequence: SequenceEmail[];
}

const TYPE_KEY_MAP: Record<SequenceEmailType, string> = {
  'Problem Email': 'types.problem',
  'Bubble Up': 'types.bubbleUp',
  'Make It Real': 'types.makeItReal',
  'Second Problem': 'types.secondProblem',
  'Breakup': 'types.breakup',
};

export function SequencePreview({ sequence }: Props) {
  const { t } = useTranslation('sequences');
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  const handleCopy = async (email: SequenceEmail) => {
    const text = `${email.subject}\n\n${email.body}`;
    await navigator.clipboard.writeText(text);
    setCopiedIdx(email.email);
    setTimeout(() => setCopiedIdx(null), 1500);
  };

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-bold text-brand-50">
        {t('preview.header', { count: sequence.length })}
      </h2>
      <div className="space-y-3">
        {sequence.map((email) => (
          <div
            key={email.email}
            className="rounded-2xl p-5"
            style={{
              background: 'rgba(8, 16, 48, 0.6)',
              border: '1px solid rgb(var(--brand-rgb) / 0.15)',
              backdropFilter: 'blur(16px)',
              WebkitBackdropFilter: 'blur(16px)',
            }}
          >
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <span
                  className="text-xs font-semibold px-2 py-0.5 rounded-full"
                  style={{ background: 'rgba(0, 51, 230, 0.3)', color: '#85a8ff' }}
                >
                  {t('preview.emailLabel', { index: email.email })}
                </span>
                <span className="text-xs text-brand-400">
                  {t(TYPE_KEY_MAP[email.type])}
                </span>
                <span className="text-xs text-[#3a5299]">
                  · {t('preview.sendDay', { day: email.sendDay })}
                </span>
              </div>
              <button
                type="button"
                onClick={() => handleCopy(email)}
                className="text-xs px-2.5 py-1 rounded-lg transition-colors"
                style={{
                  background: 'rgb(var(--brand-rgb) / 0.1)',
                  border: '1px solid rgb(var(--brand-rgb) / 0.25)',
                  color: '#85a8ff',
                }}
              >
                {copiedIdx === email.email ? t('preview.copied') : t('preview.copy')}
              </button>
            </div>
            <p className="text-sm font-semibold text-brand-50 mb-2">{email.subject}</p>
            <pre className="text-sm text-[#b9cdff] whitespace-pre-wrap font-sans leading-relaxed">
              {email.body}
            </pre>
          </div>
        ))}
      </div>
    </div>
  );
}
