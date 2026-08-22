import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TranscriptTurn } from '../../../types';

const CARD_STYLE = {
  background: 'rgb(var(--surface-card) / 0.6)',
  border: '1px solid rgb(var(--brand-rgb) / 0.12)',
} as const;

export function TranscriptView({ transcript }: { transcript: TranscriptTurn[] }) {
  const { t } = useTranslation('report');
  const [expanded, setExpanded] = useState(false);

  if (!transcript || transcript.length === 0) return null;

  return (
    <div style={CARD_STYLE} className="rounded-2xl p-6">
      <button
        onClick={() => setExpanded((v) => !v)}
        className="w-full flex items-center justify-between text-sm font-semibold text-content-primary"
      >
        <span>
          {expanded ? t('transcript.hide') : t('transcript.show')}
          <span className="ml-2 text-xs font-normal text-brand">
            {t('history.turns', { count: transcript.length })}
          </span>
        </span>
        <svg
          className={`w-4 h-4 text-brand transition-transform ${expanded ? 'rotate-180' : ''}`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {expanded && (
        <div className="mt-5 space-y-3">
          {transcript.map((turn, i) => (
            <div
              key={`${turn.timestamp}-${turn.role}-${i}`}
              className={`flex flex-col ${turn.role === 'rep' ? 'items-end' : 'items-start'}`}
            >
              <span className="text-xs text-brand mb-1 px-1">
                {turn.role === 'rep' ? t('transcript.rep') : t('transcript.prospect')}
              </span>
              <div
                className="max-w-[80%] px-3 py-2 rounded-xl text-sm leading-relaxed"
                style={
                  turn.role === 'rep'
                    ? {
                        background: 'var(--brand-gradient)',
                        color: '#fff',
                        borderTopRightRadius: 4,
                      }
                    : {
                        background: 'rgb(var(--brand-rgb) / 0.12)',
                        border: '1px solid rgb(var(--brand-rgb) / 0.2)',
                        color: 'rgb(var(--text-secondary))',
                        borderTopLeftRadius: 4,
                      }
                }
              >
                {turn.content}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
