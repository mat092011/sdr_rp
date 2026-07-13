import { useTranslation } from 'react-i18next';
import type { CoachingReport, TranscriptTurn } from '../../../types';
import { PillarBar } from '../../../components/ui';
import { TranscriptView } from './TranscriptView';

export function ReportDetail({ report, transcript }: { report: CoachingReport; transcript?: TranscriptTurn[] }) {
  const { t } = useTranslation('report');
  const pillars = Object.entries(report.pillars).map(([key, data]) => ({
    label: t(`pillars.${key}`, { defaultValue: key }),
    score: data.score,
    feedback: data.feedback,
  }));

  return (
    <div className="mt-4 pt-4 space-y-5" style={{ borderTop: '1px solid rgb(var(--brand-rgb) / 0.12)' }}>
      {/* Summary */}
      {report.summary && <p className="text-sm text-content-secondary leading-relaxed">{report.summary}</p>}

      {/* Pillars */}
      <div className="space-y-3">
        <p className="text-xs font-semibold text-content-muted uppercase tracking-wide">{t('pillarBreakdown')}</p>
        {pillars.map((p) => (
          <div key={p.label}>
            <PillarBar label={p.label} score={p.score} />
            <p className="text-xs text-brand mt-1 leading-relaxed">{p.feedback}</p>
          </div>
        ))}
      </div>

      {/* Best / Worst */}
      {(report.bestMoment?.quote || report.worstMoment?.quote) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {report.bestMoment?.quote && (
            <div className="rounded-xl p-3 space-y-1" style={{ background: 'rgb(var(--ok-rgb) / 0.07)', border: '1px solid rgb(var(--ok-rgb) / 0.2)' }}>
              <p className="text-xs font-semibold text-green-400">{t('bestMoment')}</p>
              <p className="text-xs text-content-secondary italic">"{report.bestMoment.quote}"</p>
              <p className="text-xs text-content-muted">{report.bestMoment.why}</p>
            </div>
          )}
          {report.worstMoment?.quote && (
            <div className="rounded-xl p-3 space-y-1" style={{ background: 'rgb(var(--bad-rgb) / 0.07)', border: '1px solid rgb(var(--bad-rgb) / 0.2)' }}>
              <p className="text-xs font-semibold text-red-400">{t('worstMoment')}</p>
              <p className="text-xs text-content-secondary italic">"{report.worstMoment.quote}"</p>
              <p className="text-xs text-content-muted">{report.worstMoment.why}</p>
            </div>
          )}
        </div>
      )}

      {/* Improvements */}
      {(report.topImprovements ?? []).length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-semibold text-content-muted uppercase tracking-wide">{t('topImprovements')}</p>
          {(report.topImprovements ?? []).map((item, i) => (
            <div key={i} className="flex gap-2 text-sm text-content-secondary">
              <span className="text-brand font-bold flex-shrink-0">{i + 1}.</span>
              <span>{item}</span>
            </div>
          ))}
        </div>
      )}

      {/* Next drill */}
      {report.nextDrill?.name && (
        <div className="rounded-xl p-3" style={{ background: 'rgb(var(--brand-rgb) / 0.08)', border: '1px solid rgb(var(--brand-rgb) / 0.2)' }}>
          <p className="text-xs font-semibold text-content-muted mb-1">{t('nextDrill')}: {report.nextDrill.name}</p>
          <p className="text-xs text-content-secondary">{report.nextDrill.description}</p>
        </div>
      )}

      {/* Full transcript */}
      {transcript && <TranscriptView transcript={transcript} />}
    </div>
  );
}
