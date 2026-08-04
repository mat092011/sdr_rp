import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { aiApi } from '../../api/gateway';
import { qk } from '../../api/queryKeys';
import { DislikeFeedbackPopover } from './DislikeFeedbackPopover';
import type { GeneratedEmailContent } from '../../types';

interface Props {
  feature: 'generate' | 'sequences';
  /** The saved generation. Without one there is nothing to attach a vote to. */
  generationId?: string | null;
  /** The copy itself, so a rejection can be corrected in place. */
  emails: GeneratedEmailContent[];
  /** Current verdict, when this bar is rendered over stored history. */
  liked?: boolean | null;
  /** Re-runs the same request. Omitted where there is no form to re-run. */
  onRegenerate?: () => void;
}

/**
 * Like, dislike, regenerate.
 *
 * This is the only measurement in the pipeline reflecting a human judgement
 * about usefulness — validator pass rates and admission decisions are all the
 * system assessing itself. It replaced a "used it / discarded it" pair, which
 * asked about an outcome the app cannot see and got answered before the seller
 * knew: the question a reader can answer immediately is whether the copy is any
 * good.
 *
 * The vote is a real request, not fire-and-forget telemetry: it has visible
 * state and lands in the dataset, so a failure is shown rather than swallowed.
 * Regeneration is recorded separately — a chain of three attempts says the first
 * two were not good enough, which no single vote captures.
 */
export function FeedbackBar({ feature, generationId, emails, liked, onRegenerate }: Props) {
  const { t } = useTranslation('generate');
  const queryClient = useQueryClient();
  const [vote, setVote] = useState<boolean | null>(liked ?? null);
  const [asking, setAsking] = useState(false);
  const [failed, setFailed] = useState(false);

  // Nothing was saved, so there is nothing to vote on. Regeneration still works.
  const canVote = !!generationId;

  const send = (
    liked: boolean,
    payload: { reason?: string; correctedEmails?: GeneratedEmailContent[] } = {},
  ): void => {
    if (!generationId) return;
    setVote(liked);
    setAsking(false);
    setFailed(false);
    void aiApi
      .voteGeneratedEmail(generationId, { liked, ...payload })
      .then(() => {
        void queryClient.invalidateQueries({ queryKey: qk.generatedEmails() });
        void queryClient.invalidateQueries({ queryKey: qk.generatedEmail(generationId) });
      })
      .catch(() => {
        // Put the buttons back rather than leaving a verdict on screen that no
        // review will ever see.
        setVote(null);
        setFailed(true);
      });
  };

  const regenerate = (): void => {
    if (!onRegenerate) return;
    if (generationId) {
      void aiApi
        .generationFeedback({ feature, action: 'regenerated', generatedEmailId: generationId })
        .catch(() => {});
    }
    onRegenerate();
  };

  const voteButtonStyle = (active: boolean) =>
    active
      ? {
          background: 'rgb(var(--brand-rgb) / 0.15)',
          border: '1px solid rgb(var(--brand-rgb) / 0.35)',
          color: 'rgb(var(--brand-600-rgb))',
        }
      : { border: '1px solid rgb(var(--brand-rgb) / 0.15)' };

  return (
    <div className="mt-3">
      <div className="flex items-center gap-2 flex-wrap">
        <p className="text-xs text-content-faint mr-1">{t('feedback.question')}</p>

        {canVote && (
          <>
            <button
              type="button"
              onClick={() => send(true)}
              aria-pressed={vote === true}
              className="text-xs font-medium px-2.5 py-1 rounded-lg transition-colors"
              style={voteButtonStyle(vote === true)}
            >
              {t('feedback.like')}
            </button>

            {/* `relative` anchors the popover to this button rather than to the
                page, so the question appears where the click happened. */}
            <span className="relative">
              <button
                type="button"
                onClick={() => setAsking((open) => !open)}
                aria-pressed={vote === false}
                aria-expanded={asking}
                className="text-xs font-medium px-2.5 py-1 rounded-lg transition-colors"
                style={voteButtonStyle(vote === false)}
              >
                {t('feedback.dislike')}
              </button>
              {asking && (
                <DislikeFeedbackPopover
                  emails={emails}
                  onSubmit={(payload) => send(false, payload)}
                  onClose={() => setAsking(false)}
                />
              )}
            </span>
          </>
        )}

        {onRegenerate && (
          <button
            type="button"
            onClick={regenerate}
            className="text-xs font-medium px-2.5 py-1 rounded-lg transition-colors"
            style={{ border: '1px solid rgb(var(--brand-rgb) / 0.15)' }}
          >
            {t('feedback.regenerate')}
          </button>
        )}
      </div>

      {vote !== null && !failed && (
        <p className="text-xs text-content-faint mt-2">
          {t(`feedback.thanks.${vote ? 'liked' : 'disliked'}`)}
        </p>
      )}
      {failed && <p className="text-xs text-red-300 mt-2">{t('feedback.voteFailed')}</p>}
    </div>
  );
}
