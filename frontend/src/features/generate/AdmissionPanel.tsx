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
      ? { bg: 'rgb(var(--warn-rgb) / 0.08)', border: 'rgb(var(--warn-rgb) / 0.25)', text: 'rgb(var(--warn-text))' }
      : { bg: 'rgb(var(--info-rgb) / 0.08)', border: 'rgb(var(--info-rgb) / 0.25)', text: 'rgb(var(--info-text))' };

  return (
    <div
      className="rounded-xl px-4 py-3 mb-4"
      style={{ background: palette.bg, border: `1px solid ${palette.border}` }}
      role={suppressed ? 'alert' : 'status'}
    >
      <div className="flex items-start justify-between gap-3 mb-1">
        <p className="text-sm font-medium" style={{ color: palette.text }}>
          {t(`admission.status.${admission.status}`, { defaultValue: t('admission.status.fallback') })}
        </p>
        <span className="flex-shrink-0 text-xs text-content-muted">
          {t(`admission.evidence.${admission.evidenceLevel}`)}
        </span>
      </div>

      <p className="text-xs text-content-secondary">
        {t(`admission.reason.${admission.reasonCode}`, { defaultValue: t('admission.reason.fallback') })}
      </p>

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
