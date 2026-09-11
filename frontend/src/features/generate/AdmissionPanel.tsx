import { useTranslation } from 'react-i18next';
import type { AdmissionDecision } from '../../types';

interface Props {
  admission: AdmissionDecision;
  /** True when generation was declined — the panel then replaces the output. */
  suppressed: boolean;
}

/**
 * Shows why the evidence behind a generation was, or was not, good enough.
 *
 * Two jobs. When copy was produced, it explains what the copy is grounded in so
 * the seller can judge it rather than trusting it. When generation was declined,
 * it replaces the output entirely and says what to fix — a blocked request must
 * never look like a broken one.
 */
export function AdmissionPanel({ admission, suppressed }: Props) {
  const { t } = useTranslation('generate');

  // A high/medium verdict on a successful generation is not worth interrupting
  // for — the copy is the answer. Only surface caveats and refusals.
  if (!suppressed && (admission.evidenceLevel === 'high' || admission.evidenceLevel === 'medium')) {
    return null;
  }

  const tone = suppressed ? 'warn' : 'info';
  const palette =
    tone === 'warn'
      ? { box: 'border-warning-border bg-warning-surface', text: 'text-warning-on' }
      : { box: 'border-info-border bg-info-surface', text: 'text-info-on' };

  return (
    <div
      className={`mb-4 rounded-card border px-4 py-3 ${palette.box}`}
      role={suppressed ? 'alert' : 'status'}
    >
      <div className="flex items-start justify-between gap-3 mb-1">
        <p className={`text-label font-semibold ${palette.text}`}>
          {t(`admission.status.${admission.status}`, { defaultValue: t('admission.status.fallback') })}
        </p>
        <span className="shrink-0 text-caption text-content-muted">
          {t(`admission.evidence.${admission.evidenceLevel}`)}
        </span>
      </div>

      <p className="text-caption leading-relaxed text-content-secondary">
        {t(`admission.reason.${admission.reasonCode}`, { defaultValue: t('admission.reason.fallback') })}
      </p>

      {admission.remediation.length > 0 && (
        <>
          <p className="mt-2 mb-1 text-caption font-medium text-content-muted">{t('admission.tryThis')}</p>
          <ul className="list-inside list-disc space-y-0.5 text-caption text-content-secondary">
            {admission.remediation.map((r) => (
              <li key={r}>{t(`admission.remediation.${r}`, { defaultValue: r })}</li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
