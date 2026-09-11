import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { CallReport } from '../../../types';
import { GRADE_STYLES, GRADE_FALLBACK, warmthColor } from '../../../lib/styles';
import { formatDate } from '../../../lib/format';

/**
 * One coached call as a list row that opens its report.
 *
 * Shared by call history and a campaign's calls section, which had drifted into two different
 * drawings of the same thing. The campaign version was a card that expanded a second, abridged copy
 * of the whole report inline, beside a "Practice" button that opened a blank call setup with the
 * campaign forgotten; at 390px its seven inline pieces collapsed into a 60px column with "Cold" and
 * "Call" on separate lines. `/report/:id` has existed since Phase 2, so a row is a link.
 *
 * `showCampaign` is off inside a campaign, where every row would otherwise carry that campaign's own
 * name as a chip.
 */
export function CallReportRow({ report, showCampaign = true }: { report: CallReport; showCampaign?: boolean }) {
  const { t, i18n } = useTranslation(['report', 'train']);
  const grade = GRADE_STYLES[report.grade] ?? GRADE_FALLBACK;
  const warmth = warmthColor(report.warmthFinal);
  const callType = t(`train:callTypes.${report.callType}`, { defaultValue: report.callType });
  const title = showCampaign && report.campaign?.name ? report.campaign.name : callType;

  return (
    <Link
      to={`/report/${report.id}`}
      className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-brand-surface"
    >
      <span
        className="flex size-8 shrink-0 items-center justify-center rounded-control text-label font-bold"
        style={{ background: grade.bg, border: `1px solid ${grade.border}`, color: grade.text }}
        aria-label={t('report:gradeLabel', { grade: report.grade ?? '?' })}
      >
        {report.grade ?? '?'}
      </span>

      <span className="min-w-0 flex-1">
        <span className="block truncate text-label text-content-primary">{title}</span>
        <span className="block truncate text-caption text-content-muted">
          {showCampaign && report.campaign?.name ? `${callType} · ` : ''}
          {report.language?.toUpperCase() ?? 'EN'}
          <span className="sm:hidden"> · {t('report:history.turns', { count: report.transcript?.length ?? 0 })}</span>
        </span>
      </span>

      {/* Labelled: a bare "7.5" between the name and the turn count could have been any score. */}
      <span className="hidden shrink-0 text-caption sm:block">
        <span className="text-content-muted">{t('train:session.warmth')} </span>
        <span className="font-semibold tabular-nums" style={{ color: warmth.text }}>
          {Number(report.warmthFinal).toFixed(1)}
        </span>
      </span>
      <span className="hidden w-20 shrink-0 text-right text-caption text-content-muted sm:block">
        {t('report:history.turns', { count: report.transcript?.length ?? 0 })}
      </span>
      <time
        dateTime={report.createdAt}
        className="w-16 shrink-0 text-right text-caption text-content-muted tabular-nums"
      >
        {formatDate(report.createdAt, i18n.language, { day: 'numeric', month: 'short' })}
      </time>
    </Link>
  );
}
