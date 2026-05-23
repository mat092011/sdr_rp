import { useTranslation } from 'react-i18next';
import type { CoachingReport } from '../../../types';
import { PillarBar } from './PillarBar';

export function ReportDetail({ report }: { report: CoachingReport }) {
  const { t } = useTranslation('report');
  const pillars = [
    { label: t('pillars.opening'), score: report.pillars.opening.score, feedback: report.pillars.opening.feedback },
    { label: t('pillars.discovery'), score: report.pillars.discovery.score, feedback: report.pillars.discovery.feedback },
    { label: t('pillars.valueProposition'), score: report.pillars.valueProposition.score, feedback: report.pillars.valueProposition.feedback },
    { label: t('pillars.objectionHandling'), score: report.pillars.objectionHandling.score, feedback: report.pillars.objectionHandling.feedback },
    { label: t('pillars.closing'), score: report.pillars.closing.score, feedback: report.pillars.closing.feedback },
  ];

  return (
    <div className="mt-4 pt-4 space-y-5" style={{ borderTop: '1px solid rgb(var(--brand-rgb) / 0.12)' }}>
      {/* Summary */}
      <p className="text-sm text-[#b9cdff] leading-relaxed">{report.summary}</p>

      {/* Pillars */}
      <div className="space-y-3">
        <p className="text-xs font-semibold text-brand-300 uppercase tracking-wide">{t('pillarBreakdown')}</p>
        {pillars.map((p) => (
          <div key={p.label}>
            <PillarBar label={p.label} score={p.score} />
            <p className="text-xs text-brand-400 mt-1 leading-relaxed">{p.feedback}</p>
          </div>
        ))}
      </div>

      {/* Best / Worst */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="rounded-xl p-3 space-y-1" style={{ background: 'rgba(34,197,94,0.07)', border: '1px solid rgba(34,197,94,0.2)' }}>
          <p className="text-xs font-semibold text-green-400">{t('bestMoment')}</p>
          <p className="text-xs text-[#b9cdff] italic">"{report.bestMoment.quote}"</p>
          <p className="text-xs text-brand-300">{report.bestMoment.why}</p>
        </div>
        <div className="rounded-xl p-3 space-y-1" style={{ background: 'rgba(239,68,68,0.07)', border: '1px solid rgba(239,68,68,0.2)' }}>
          <p className="text-xs font-semibold text-red-400">{t('worstMoment')}</p>
          <p className="text-xs text-[#b9cdff] italic">"{report.worstMoment.quote}"</p>
          <p className="text-xs text-brand-300">{report.worstMoment.why}</p>
        </div>
      </div>

      {/* Improvements */}
      <div className="space-y-2">
        <p className="text-xs font-semibold text-brand-300 uppercase tracking-wide">{t('topImprovements')}</p>
        {report.topImprovements.map((item, i) => (
          <div key={i} className="flex gap-2 text-sm text-[#b9cdff]">
            <span className="text-brand-400 font-bold flex-shrink-0">{i + 1}.</span>
            <span>{item}</span>
          </div>
        ))}
      </div>

      {/* Next drill */}
      <div className="rounded-xl p-3" style={{ background: 'rgb(var(--brand-rgb) / 0.08)', border: '1px solid rgb(var(--brand-rgb) / 0.2)' }}>
        <p className="text-xs font-semibold text-brand-300 mb-1">{t('nextDrill')}: {report.nextDrill.name}</p>
        <p className="text-xs text-[#b9cdff]">{report.nextDrill.description}</p>
      </div>
    </div>
  );
}
