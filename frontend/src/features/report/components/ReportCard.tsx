import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { CallReport, CallType } from '../../../types';
import { GradeBadge } from './GradeBadge';
import { WarmthDot } from './WarmthDot';
import { ReportDetail } from './ReportDetail';

const CARD_STYLE = {
  background: 'rgba(8, 16, 48, 0.6)',
  border: '1px solid rgba(77, 120, 255, 0.15)',
  backdropFilter: 'blur(16px)',
  WebkitBackdropFilter: 'blur(16px)',
};

const CALL_TYPE_LABELS: Record<CallType, string> = {
  cold_call: 'Cold Call',
  discovery: 'Discovery',
  demo: 'Product Demo',
  objection_handling: 'Objection Handling',
  closing: 'Closing',
  negotiation: 'Negotiation',
};

export function ReportCard({ report: callReport }: { report: CallReport }) {
  const [expanded, setExpanded] = useState(false);
  const navigate = useNavigate();

  const date = new Date(callReport.createdAt).toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric',
  });
  const time = new Date(callReport.createdAt).toLocaleTimeString('en-US', {
    hour: '2-digit', minute: '2-digit',
  });
  const turnCount = callReport.transcript?.length ?? 0;
  const callLabel = CALL_TYPE_LABELS[callReport.callType as CallType] ?? callReport.callType;

  return (
    <div className="rounded-2xl p-4" style={CARD_STYLE}>
      {/* Header row */}
      <div className="flex items-center gap-3">
        <GradeBadge grade={callReport.grade ?? '?'} />

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-semibold text-[#f0f4ff]">{callLabel}</span>
            <span
              className="text-xs px-2 py-0.5 rounded-full"
              style={{ background: 'rgba(77,120,255,0.12)', color: '#85a8ff', border: '1px solid rgba(77,120,255,0.2)' }}
            >
              {callReport.language?.toUpperCase() ?? 'EN'}
            </span>
          </div>
          <div className="flex items-center gap-3 mt-0.5 flex-wrap">
            <span className="text-xs text-[#4d78ff]">{date} · {time}</span>
            <span className="text-xs text-[#4d78ff]">{turnCount} turns</span>
            <span className="text-xs text-[#85a8ff]">Warmth: <WarmthDot score={callReport.warmthFinal} /></span>
            {callReport.report?.overallScore != null && (
              <span className="text-xs text-[#85a8ff]">Score: <span className="text-[#f0f4ff] font-medium">{callReport.report.overallScore}/100</span></span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 flex-shrink-0">
          <button
            onClick={() => navigate('/train')}
            className="text-xs font-medium px-3 py-1.5 rounded-lg transition-colors text-[#85a8ff] hover:text-[#f0f4ff]"
            style={{ border: '1px solid rgba(77,120,255,0.2)', background: 'rgba(77,120,255,0.06)' }}
          >
            Practice
          </button>
          <button
            onClick={() => setExpanded((v) => !v)}
            className="text-xs font-medium px-3 py-1.5 rounded-lg transition-colors text-[#f0f4ff]"
            style={{
              background: expanded ? 'rgba(0,51,230,0.2)' : 'rgba(0,51,230,0.12)',
              border: '1px solid rgba(0,120,255,0.3)',
            }}
          >
            {expanded ? 'Hide' : 'View report'}
          </button>
        </div>
      </div>

      {/* Expanded detail */}
      {expanded && callReport.report && <ReportDetail report={callReport.report} />}
    </div>
  );
}
