import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { CallReport, CallType } from '../../../types';
import { GradeBadge } from './GradeBadge';
import { WarmthDot } from './WarmthDot';
import { ReportDetail } from './ReportDetail';

const CARD_STYLE = {
  background: 'rgba(8, 16, 48, 0.6)',
  border: '1px solid rgb(var(--brand-rgb) / 0.15)',
  backdropFilter: 'blur(16px)',
  WebkitBackdropFilter: 'blur(16px)',
};

export function ReportCard({ report: callReport }: { report: CallReport }) {
  const { t, i18n } = useTranslation(['report', 'train']);
  const [expanded, setExpanded] = useState(false);
  const navigate = useNavigate();

  const date = new Date(callReport.createdAt).toLocaleDateString(i18n.language, {
    month: 'short', day: 'numeric', year: 'numeric',
  });
  const time = new Date(callReport.createdAt).toLocaleTimeString(i18n.language, {
    hour: '2-digit', minute: '2-digit',
  });
  const turnCount = callReport.transcript?.length ?? 0;
  const callLabel = t(`train:callTypes.${callReport.callType as CallType}`, { defaultValue: callReport.callType });

  return (
    <div className="rounded-2xl p-4" style={CARD_STYLE}>
      {/* Header row */}
      <div className="flex items-center gap-3">
        <GradeBadge grade={callReport.grade ?? '?'} />

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-semibold text-brand-50">{callLabel}</span>
            <span
              className="text-xs px-2 py-0.5 rounded-full"
              style={{ background: 'rgb(var(--brand-rgb) / 0.12)', color: '#85a8ff', border: '1px solid rgb(var(--brand-rgb) / 0.2)' }}
            >
              {callReport.language?.toUpperCase() ?? 'EN'}
            </span>
            {callReport.campaign && (
              <Link
                to={`/campaigns/${callReport.campaign.id}`}
                className="text-xs px-2 py-0.5 rounded-full hover:opacity-80 transition-opacity"
                style={{ background: 'rgba(167,139,250,0.15)', color: '#c4b5fd', border: '1px solid rgba(167,139,250,0.3)' }}
              >
                {callReport.campaign.name}
              </Link>
            )}
          </div>
          <div className="flex items-center gap-3 mt-0.5 flex-wrap">
            <span className="text-xs text-brand-400">{date} · {time}</span>
            <span className="text-xs text-brand-400">{t('report:history.turns', { count: turnCount })}</span>
            <span className="text-xs text-brand-300">{t('report:history.warmth')} <WarmthDot score={callReport.warmthFinal} /></span>
            {callReport.report?.overallScore != null && (
              <span className="text-xs text-brand-300">{t('report:history.score')} <span className="text-brand-50 font-medium">{callReport.report.overallScore}/100</span></span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 flex-shrink-0">
          <button
            onClick={() => navigate('/train')}
            className="text-xs font-medium px-3 py-1.5 rounded-lg transition-colors text-brand-300 hover:text-brand-50"
            style={{ border: '1px solid rgb(var(--brand-rgb) / 0.2)', background: 'rgb(var(--brand-rgb) / 0.06)' }}
          >
            {t('report:history.practice')}
          </button>
          <button
            onClick={() => setExpanded((v) => !v)}
            className="text-xs font-medium px-3 py-1.5 rounded-lg transition-colors text-brand-50"
            style={{
              background: expanded ? 'rgba(0,51,230,0.2)' : 'rgba(0,51,230,0.12)',
              border: '1px solid rgba(0,120,255,0.3)',
            }}
          >
            {expanded ? t('report:history.hide') : t('report:history.viewReport')}
          </button>
        </div>
      </div>

      {/* Expanded detail */}
      {expanded && callReport.report && (
        <ReportDetail report={callReport.report} transcript={callReport.transcript} />
      )}
    </div>
  );
}
