import { useTranslation } from 'react-i18next';
import type { CoachingReport } from '../../../types';
import { PillarBar } from './PillarBar';

export function ReportDetail({ report }: { report: CoachingReport }) {
  const { t } = useTranslation();
  const pillars = [
    { label: t('report.pillar.opening'), score: report.pillars.opening.score, feedback: report.pillars.opening.feedback },
    { label: t('report.pillar.discovery'), score: report.pillars.discovery.score, feedback: report.pillars.discovery.feedback },
    { label: t('report.pillar.valueProp'), score: report.pillars.valueProposition.score, feedback: report.pillars.valueProposition.feedback },
    { label: t('report.pillar.objections'), score: report.pillars.objectionHandling.score, feedback: report.pillars.objectionHandling.feedback },
    { label: t('report.pillar.closing'), score: report.pillars.closing.score, feedback: report.pillars.closing.feedback },
  ];

  return (
    <div className="mt-4 pt-4 space-y-5" style={{ borderTop: '1px solid rgba(77,120,255,0.12)' }}>
      {/* Summary */}
      <p className="text-sm text-[#b9cdff] leading-relaxed">{report.summary}</p>

      {/* Pillars */}
      <div className="space-y-3">
        <p className="text-xs font-semibold text-[#85a8ff] uppercase tracking-wide">{t('report.pillarScores')}</p>
        {pillars.map((p) => (
          <div key={p.label}>
            <PillarBar label={p.label} score={p.score} />
            <p className="text-xs text-[#4d78ff] mt-1 leading-relaxed">{p.feedback}</p>
          </div>
        ))}
      </div>

      {/* Best / Worst */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="rounded-xl p-3 space-y-1" style={{ background: 'rgba(34,197,94,0.07)', border: '1px solid rgba(34,197,94,0.2)' }}>
          <p className="text-xs font-semibold text-green-400">{t('report.bestMoment')}</p>
          <p className="text-xs text-[#b9cdff] italic">"{report.bestMoment.quote}"</p>
          <p className="text-xs text-[#85a8ff]">{report.bestMoment.why}</p>
        </div>
        <div className="rounded-xl p-3 space-y-1" style={{ background: 'rgba(239,68,68,0.07)', border: '1px solid rgba(239,68,68,0.2)' }}>
          <p className="text-xs font-semibold text-red-400">{t('report.worstMoment')}</p>
          <p className="text-xs text-[#b9cdff] italic">"{report.worstMoment.quote}"</p>
          <p className="text-xs text-[#85a8ff]">{report.worstMoment.why}</p>
        </div>
      </div>

      {/* Improvements */}
      <div className="space-y-2">
        <p className="text-xs font-semibold text-[#85a8ff] uppercase tracking-wide">{t('report.topImprovements')}</p>
        {report.topImprovements.map((item, i) => (
          <div key={i} className="flex gap-2 text-sm text-[#b9cdff]">
            <span className="text-[#4d78ff] font-bold flex-shrink-0">{i + 1}.</span>
            <span>{item}</span>
          </div>
        ))}
      </div>

      {/* Next drill */}
      <div className="rounded-xl p-3" style={{ background: 'rgba(77,120,255,0.08)', border: '1px solid rgba(77,120,255,0.2)' }}>
        <p className="text-xs font-semibold text-[#85a8ff] mb-1">{t('report.nextDrillLabel', { name: report.nextDrill.name })}</p>
        <p className="text-xs text-[#b9cdff]">{report.nextDrill.description}</p>
      </div>
    </div>
  );
}
