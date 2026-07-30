import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { aiApi } from '../../api/gateway';
import { inputClass, btnXsPrimary, btnXsSecondary } from '../../lib/styles';
import type { AdmissionDecision } from '../../types';

interface Props {
  feature: 'generate' | 'sequences';
  campaignId?: string;
  researchRunId?: string;
  signalId?: string;
  framework?: string;
  admission?: AdmissionDecision;
  /** Ties the action to the exact evidence decision that produced the copy. */
  briefId?: string;
}

/**
 * Asks whether the seller actually used the output.
 *
 * This is the only measurement in the pipeline reflecting a human judgement about
 * usefulness — validator pass rates and admission decisions are all
 * pre-production. Without it, "quality" can only be assessed by the system that
 * produced the copy.
 *
 * Discarding prompts for a reason because that free text is the most useful
 * field in the dataset; it is optional because a required one would just get
 * filled with noise.
 */
export function FeedbackBar({ feature, campaignId, researchRunId, signalId, framework, admission, briefId }: Props) {
  const { t } = useTranslation('generate');
  const [submitted, setSubmitted] = useState<'accepted' | 'discarded' | null>(null);
  const [askingReason, setAskingReason] = useState(false);
  const [reason, setReason] = useState('');

  const send = (action: 'accepted' | 'discarded', withReason?: string): void => {
    setSubmitted(action);
    setAskingReason(false);
    // Deliberately not awaited and errors swallowed: this is telemetry, and a
    // failed insert must not present as a failed user action.
    void aiApi
      .generationFeedback({
        feature,
        action,
        campaignId,
        researchRunId,
        signalId,
        framework,
        admissionStatus: admission?.status,
        evidenceLevel: admission?.evidenceLevel,
        messageBriefId: briefId,
        reason: withReason?.trim() || undefined,
      })
      .catch(() => {});
  };

  if (submitted) {
    return <p className="text-xs text-content-faint mt-3">{t(`feedback.thanks.${submitted}`)}</p>;
  }

  if (askingReason) {
    return (
      <div className="mt-3 space-y-2">
        <p className="text-xs text-content-muted">{t('feedback.reasonPrompt')}</p>
        <input
          autoFocus
          className={inputClass}
          placeholder={t('feedback.reasonPlaceholder')}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') send('discarded', reason);
          }}
        />
        <div className="flex gap-2">
          <button className={btnXsPrimary} onClick={() => send('discarded', reason)}>
            {t('feedback.submitReason')}
          </button>
          {/* Skipping still records the discard — the action matters more than
              the explanation, and forcing one would cost us the action too. */}
          <button className={btnXsSecondary} onClick={() => send('discarded')}>
            {t('feedback.skipReason')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-3 flex items-center gap-3 flex-wrap">
      <p className="text-xs text-content-faint">{t('feedback.question')}</p>
      <button
        className="text-xs font-medium text-content-muted hover:text-content-primary"
        onClick={() => send('accepted')}
      >
        {t('feedback.used')}
      </button>
      <span className="text-content-faint">·</span>
      <button
        className="text-xs font-medium text-content-muted hover:text-content-primary"
        onClick={() => setAskingReason(true)}
      >
        {t('feedback.discarded')}
      </button>
    </div>
  );
}
