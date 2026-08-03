import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { campaignApi } from '../../../api/gateway';
import { qk } from '../../../api/queryKeys';
import { STATIC_QUERY } from '../../../api/queryDefaults';
import type { ReadinessCheck, ReadinessSeverity } from '../../../types';

interface Props {
  campaignId: string;
}

const SEVERITY_COLOR: Record<ReadinessSeverity, string> = {
  blocking: 'rgb(var(--warn-text))',
  important: 'rgb(var(--info-text))',
  optional: 'rgb(var(--content-muted))',
};

/**
 * Shows whether this campaign has the context Generate needs.
 *
 * The audited campaigns had every structured field empty while the page gave no
 * indication that mattered, so sellers blamed the copy for problems the copy
 * could not have solved — the model was inferring a product from a marketing
 * paragraph because nothing else was there.
 *
 * Gaps are listed in the order worth fixing, which is not the order the form
 * presents them: a campaign missing both a tone preference and any product
 * capability needs to hear about the capability.
 */
export function ReadinessPanel({ campaignId }: Props) {
  const { t } = useTranslation('campaigns');

  const { data, isLoading } = useQuery({
    queryKey: qk.campaignReadiness(campaignId),
    queryFn: () => campaignApi.getReadiness(campaignId),
    ...STATIC_QUERY,
  });

  if (isLoading || !data) return null;

  const barColor = data.hasBlockingGap
    ? 'rgb(var(--warn-rgb))'
    : data.score === 100
      ? 'rgb(var(--ok-rgb))'
      : 'rgb(var(--info-rgb))';

  return (
    <div className="rounded-xl p-4 mb-4" style={{ border: '1px solid rgb(var(--brand-rgb) / 0.15)' }}>
      <div className="flex items-center justify-between gap-3 mb-2">
        <p className="text-sm font-semibold text-content-primary">{t('readiness.title')}</p>
        <span className="text-xs text-content-muted">{t('readiness.score', { score: data.score })}</span>
      </div>

      <div className="h-1.5 rounded-full mb-3" style={{ background: 'rgb(var(--brand-rgb) / 0.12)' }}>
        <div
          className="h-full rounded-full transition-all"
          style={{ width: `${data.score}%`, background: barColor }}
        />
      </div>

      {data.gaps.length === 0 ? (
        <p className="text-xs" style={{ color: 'rgb(var(--ok-text))' }}>
          {t('readiness.complete')}
        </p>
      ) : (
        <>
          {/* Stating the consequence rather than "field missing" — the point is
              what the copy cannot do, not that a box is empty. */}
          <p className="text-xs text-content-muted mb-2">
            {data.hasBlockingGap ? t('readiness.blockedIntro') : t('readiness.improveIntro')}
          </p>
          <ul className="space-y-1.5">
            {data.gaps.map((gap) => (
              <GapRow key={gap.key} gap={gap} />
            ))}
          </ul>
        </>
      )}

      {data.coveredWorkflows.length > 0 && (
        <p className="text-xs text-content-faint mt-3">
          <span className="text-content-faint">{t('readiness.coveredWorkflows')} </span>
          {data.coveredWorkflows.join(', ')}
        </p>
      )}

      {/* A capability nothing substantiates still writes honest copy; it just
          cannot cite a result. Worth knowing, not worth blocking on. */}
      {data.capabilitiesWithoutProof.length > 0 && (
        <p className="text-xs text-content-muted mt-1">
          {t('readiness.noProofFor', { names: data.capabilitiesWithoutProof.join(', ') })}
        </p>
      )}
    </div>
  );
}

function GapRow({ gap }: { gap: ReadinessCheck }) {
  const { t } = useTranslation('campaigns');
  return (
    <li className="flex items-start gap-2 text-xs">
      <span className="flex-shrink-0 mt-1.5 w-1.5 h-1.5 rounded-full" style={{ background: SEVERITY_COLOR[gap.severity] }} />
      <span>
        <span className="text-content-secondary">{t(`readiness.checks.${gap.key}`, { defaultValue: gap.key })}</span>
        <span className="text-content-faint"> — {t(`readiness.impact.${gap.impact}`, { defaultValue: '' })}</span>
      </span>
    </li>
  );
}
