import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TranscriptTurn } from '../../../types';

/**
 * The whole call, behind a disclosure at the foot of the report.
 *
 * Three fixes, all small. The turn count and the speaker labels were `text-brand` — the brand *fill*
 * used as a text colour, 3.78:1 on the light card and the same mistake the Phase 3–5 sweep removed
 * from nine other call sites. The rep's bubble sat on the logo gradient, whose light end is 2.34:1
 * under white; it wears the action gradient that holds AA now. And the toggle announced nothing: it
 * is a disclosure, so it says whether it is open and which region it controls.
 */
export function TranscriptView({ transcript }: { transcript: TranscriptTurn[] }) {
  const { t } = useTranslation('report');
  const [expanded, setExpanded] = useState(false);
  const regionId = useId();

  if (!transcript || transcript.length === 0) return null;

  return (
    <section className="rounded-panel border border-brand-border bg-surface-card/60">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        aria-controls={regionId}
        className="flex w-full items-center justify-between gap-3 rounded-panel px-5 py-4 text-left transition-colors hover:bg-brand-surface sm:px-6"
      >
        <span className="text-label font-semibold text-content-primary">
          {expanded ? t('transcript.hide') : t('transcript.show')}
          <span className="ml-2 text-caption font-normal text-content-muted">
            {t('history.turns', { count: transcript.length })}
          </span>
        </span>
        <svg
          className={`size-4 shrink-0 text-content-muted transition-transform duration-(--dur-base) ${expanded ? 'rotate-180' : ''}`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          aria-hidden="true"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {expanded && (
        <ol id={regionId} className="space-y-3 border-t border-brand-border px-5 py-5 sm:px-6">
          {transcript.map((turn, i) => {
            const isRep = turn.role === 'rep';
            return (
              <li
                key={`${turn.timestamp}-${turn.role}-${i}`}
                className={`flex flex-col ${isRep ? 'items-end' : 'items-start'}`}
              >
                <span className="mb-1 px-1 text-caption text-content-muted">
                  {isRep ? t('transcript.rep') : t('transcript.prospect')}
                </span>
                <p
                  className={
                    isRep
                      ? 'max-w-[80%] rounded-card rounded-tr-sm px-3 py-2 text-label leading-relaxed text-white [background:var(--action-gradient)]'
                      : 'max-w-[80%] rounded-card rounded-tl-sm border border-brand-border bg-brand-surface px-3 py-2 text-label leading-relaxed text-content-primary'
                  }
                >
                  {turn.content}
                </p>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
