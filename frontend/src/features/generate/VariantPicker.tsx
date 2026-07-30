import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EmailDraftPreview } from './EmailDraftPreview';
import { aiApi } from '../../api/gateway';
import type { AdmissionDecision } from '../../types';

interface Props {
  primary: string;
  alternatives: string[];
  briefId?: string;
  campaignId?: string;
  framework?: string;
  admission?: AdmissionDecision;
}

/**
 * Lets the seller choose between variants, and records which they picked.
 *
 * The seller's choice *is* the ranking. The spec proposed a panel of buyer agents
 * scoring candidates in the request path; that would be several extra model calls
 * to produce an opinion, when the person about to send the email is right there
 * and their pick is both free and better evidence. The buyer panel stays in the
 * eval harness, where it grades releases rather than individual sends.
 *
 * Only rendered when the gateway actually returned alternatives — it offers a
 * choice on medium-evidence cases, since high-evidence first attempts were
 * usually right and a needless decision is a cost of its own.
 */
export function VariantPicker({ primary, alternatives, briefId, campaignId, framework, admission }: Props) {
  const { t } = useTranslation('generate');
  const [selected, setSelected] = useState(0);

  const options = [primary, ...alternatives];

  const choose = (index: number): void => {
    if (index === selected) return;
    setSelected(index);

    // Choosing an alternative is its own signal: it says the first attempt was not
    // the best one available, which is what decides whether offering a choice
    // earns its tokens. Fire-and-forget — telemetry must not disrupt the user.
    if (index > 0) {
      void aiApi
        .generationFeedback({
          feature: 'generate',
          action: 'alternative_selected',
          variantIndex: index,
          messageBriefId: briefId,
          campaignId,
          framework,
          admissionStatus: admission?.status,
          evidenceLevel: admission?.evidenceLevel,
        })
        .catch(() => {});
    }
  };

  return (
    <div>
      <div className="flex items-center gap-2 mb-3 flex-wrap">
        <p className="text-xs text-content-faint">{t('variants.label')}</p>
        {options.map((_, index) => (
          <button
            key={index}
            onClick={() => choose(index)}
            aria-pressed={index === selected}
            className="text-xs font-medium px-2.5 py-1 rounded-lg transition-colors"
            style={
              index === selected
                ? {
                    background: 'rgb(var(--brand-rgb) / 0.15)',
                    border: '1px solid rgb(var(--brand-rgb) / 0.35)',
                    color: 'rgb(var(--brand-600-rgb))',
                  }
                : { border: '1px solid rgb(var(--brand-rgb) / 0.15)' }
            }
          >
            {index === 0 ? t('variants.primary') : t('variants.option', { n: index + 1 })}
          </button>
        ))}
      </div>

      <EmailDraftPreview content={options[selected] ?? primary} />
    </div>
  );
}
