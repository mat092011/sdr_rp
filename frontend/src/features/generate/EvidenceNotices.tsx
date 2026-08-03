import { useTranslation } from 'react-i18next';
import type { EvidenceNotice, EvidenceGuidance } from '../../types';

interface Props {
  notices?: EvidenceNotice[];
  /** Actions that would make the next attempt better. */
  guidance?: EvidenceGuidance[];
  /** Named so the seller can see which capability the copy actually claims. */
  capabilityName?: string | null;
}

/**
 * What the copy above rests on, when the evidence behind it was thin.
 *
 * Deliberately advisory and deliberately below the draft: a mediocre capability
 * match or an empty proof library makes for a weaker email, not an unsafe one,
 * so the seller keeps the copy and is told what to check before sending. Only
 * the admission verdict can withhold output, and only behind a tenant flag.
 */
export function EvidenceNotices({ notices, guidance, capabilityName }: Props) {
  const { t } = useTranslation('generate');

  if (!notices?.length && !guidance?.length) return null;

  return (
    <div
      className="rounded-xl px-4 py-3 mb-4"
      style={{ background: 'rgb(var(--info-rgb) / 0.06)', border: '1px solid rgb(var(--info-rgb) / 0.2)' }}
      role="status"
    >
      <p className="text-xs font-medium mb-1" style={{ color: 'rgb(var(--info-text))' }}>
        {t('notices.title')}
      </p>
      {!!notices?.length && (
        <ul className="text-xs text-content-secondary space-y-0.5 list-disc list-inside">
          {notices.map((notice) => (
            <li key={notice}>{t(`notices.${notice}`)}</li>
          ))}
        </ul>
      )}

      {/* Separated from the notices above because these are actions rather than
          explanations. The audit was blunt that a thin email is almost never
          fixed by rewording it — it is fixed by approving the row that was
          missing, or picking the signal that was already there. */}
      {!!guidance?.length && (
        <>
          <p className="text-xs font-medium mt-2 mb-1" style={{ color: 'rgb(var(--info-text))' }}>
            {t('guidance.title')}
          </p>
          <ul className="text-xs text-content-secondary space-y-0.5 list-disc list-inside">
            {guidance.map((g, i) => (
              <li key={`${g.code}-${i}`}>
                {t(`guidance.${g.code}`, { detail: g.detail ?? '', count: g.count ?? 0 })}
              </li>
            ))}
          </ul>
        </>
      )}
      {capabilityName && (
        <p className="text-xs text-content-faint mt-2">
          {t('notices.capabilityUsed', { name: capabilityName })}
        </p>
      )}
    </div>
  );
}
