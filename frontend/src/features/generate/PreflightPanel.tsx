import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { aiApi } from '../../api/gateway';
import { qk } from '../../api/queryKeys';
import { STATIC_QUERY } from '../../api/queryDefaults';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import type { PreflightResult } from '../../types';

interface Props {
  prospectTitle: string;
  signal?: string;
  researchRunId?: string;
  signalId?: string;
  socialProof?: string;
}

/**
 * Shows what the evidence supports before a generation is spent.
 *
 * Previously the verdict only arrived with the result, so a seller discovered
 * their signal pointed at the wrong recipient *after* paying for the email — and
 * on a demo plan, after burning one of three daily slots.
 *
 * Quiet when the evidence is fine. A panel that always says something trains
 * people to stop reading it, and the interesting cases are the ones where
 * proceeding would waste effort.
 */
export function PreflightPanel({ prospectTitle, signal, researchRunId, signalId, socialProof }: Props) {
  const { t } = useTranslation('generate');

  // These are typed into, and the query keys off them. Undebounced, every
  // settled keystroke became a new key and another resolveGenerationEvidence —
  // five table reads per call, against a 60/minute limit the seller could hit
  // filling in their own form.
  const title = useDebouncedValue(prospectTitle);
  const debouncedSignal = useDebouncedValue(signal);
  const debouncedProof = useDebouncedValue(socialProof);

  // Owner fit turns on the title, so there is nothing to say without one.
  const enabled = title.trim().length > 1;

  const { data, isLoading } = useQuery({
    queryKey: qk.generatePreflight(title, debouncedSignal, researchRunId, signalId, debouncedProof),
    queryFn: () =>
      aiApi.generatePreflight({
        prospectTitle: title,
        signal: debouncedSignal,
        researchRunId,
        signalId,
        socialProof: debouncedProof,
      }),
    enabled,
    // Reference data: the answer only changes when the inputs do, and the inputs
    // are the key.
    ...STATIC_QUERY,
    retry: false,
  });

  if (!enabled || isLoading || !data) return null;

  const { admission } = data;
  const isClean = admission.status === 'send' && admission.evidenceLevel !== 'low';
  if (isClean) return null;

  // A blocking verdict with the gate on will actually refuse; with it off it is
  // advice. Saying "this will be refused" when it won't be would be a lie.
  const willRefuse = data.willSuppress;
  const palette = willRefuse
    ? { bg: 'rgb(var(--warn-rgb) / 0.08)', border: 'rgb(var(--warn-rgb) / 0.25)', text: 'rgb(var(--warn-text))' }
    : { bg: 'rgb(var(--info-rgb) / 0.08)', border: 'rgb(var(--info-rgb) / 0.25)', text: 'rgb(var(--info-text))' };

  return (
    <div
      className="rounded-xl px-4 py-3 mb-4"
      style={{ background: palette.bg, border: `1px solid ${palette.border}` }}
      role="status"
    >
      <div className="flex items-start justify-between gap-3 mb-1">
        <p className="text-sm font-medium" style={{ color: palette.text }}>
          {willRefuse
            ? t('preflight.willRefuse')
            : t(`admission.status.${admission.status}`, { defaultValue: t('preflight.heading') })}
        </p>
        <span className="flex-shrink-0 text-xs text-content-muted">
          {t(`admission.evidence.${admission.evidenceLevel}`)}
        </span>
      </div>

      <p className="text-xs text-content-secondary">
        {t(`admission.reason.${admission.reasonCode}`, { defaultValue: t('admission.reason.fallback') })}
      </p>

      <PreflightFacts data={data} />

      {admission.remediation.length > 0 && (
        <>
          <p className="text-xs text-content-faint mt-2 mb-1">{t('admission.tryThis')}</p>
          <ul className="text-xs text-content-secondary space-y-0.5 list-disc list-inside">
            {admission.remediation.map((r) => (
              <li key={r}>{t(`admission.remediation.${r}`, { defaultValue: r })}</li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

/** The specific facts behind the verdict, so it reads as a finding not an opinion. */
function PreflightFacts({ data }: { data: PreflightResult }) {
  const { t } = useTranslation('generate');
  const facts: string[] = [];

  if (data.capability) {
    facts.push(t('preflight.facts.capability', { name: data.capability.name }));
  } else if (data.uncoveredWorkflows.length > 0) {
    facts.push(t('preflight.facts.uncovered', { workflows: data.uncoveredWorkflows.join(', ') }));
  }

  if (data.hasProof) facts.push(t(`preflight.facts.proof.${data.proofFit}`));
  if (!data.signalResolved) facts.push(t('preflight.facts.manualSignal'));
  if (data.allowedSequenceLength > 0) {
    facts.push(t('preflight.facts.touches', { count: data.allowedSequenceLength }));
  }

  if (facts.length === 0) return null;
  return <p className="text-xs text-content-faint mt-1">{facts.join(' · ')}</p>;
}
