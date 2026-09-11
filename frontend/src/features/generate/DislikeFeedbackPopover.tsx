import { useEffect, useId, useRef, useState } from 'react';
import { ToggleGroup, ToggleGroupItem } from '../../components/ui/base';
import { useTranslation } from 'react-i18next';
import { useTenant } from '../../contexts/TenantContext';
import { inputClass } from '../../lib/styles';
import { Button } from '../../components/ui';
import type { GeneratedEmailContent } from '../../types';

interface Props {
  /** The copy being rejected; the correction tab starts from it. */
  emails: GeneratedEmailContent[];
  onSubmit: (payload: { reason?: string; correctedEmails?: GeneratedEmailContent[] }) => void;
  onClose: () => void;
}

type Tab = 'feedback' | 'correction';

/**
 * Asked immediately after a dislike, beside the button that caused it.
 *
 * The reason is the most useful field in the dataset and the one most likely to
 * be empty, so it is prompted at the moment of judgement and never required —
 * "Skip" still records the dislike, because the verdict matters more than the
 * explanation and demanding one would cost us both.
 *
 * A super-admin also gets a rewrite tab. That is deliberate: "this is bad" and
 * "this is what it should have said" are different data, and only the second one
 * says what good looks like. It is restricted because a correction from someone
 * who does not set the bar is just another draft — the gateway enforces this
 * independently and returns 403.
 */
export function DislikeFeedbackPopover({ emails, onSubmit, onClose }: Props) {
  const { t } = useTranslation('generate');
  const { role } = useTenant();
  const isSuperadmin = role === 'superadmin';

  const [tab, setTab] = useState<Tab>('feedback');
  const promptId = useId();
  const [reason, setReason] = useState('');
  const [drafts, setDrafts] = useState<GeneratedEmailContent[]>(emails);
  const containerRef = useRef<HTMLDivElement>(null);

  // Dismissing without submitting is a real choice, so both routes out are
  // wired: Escape and a click anywhere else.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose();
    };
    const onPointerDown = (event: MouseEvent): void => {
      if (!containerRef.current?.contains(event.target as Node)) onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [onClose]);

  const updateDraft = (position: number, body: string): void => {
    setDrafts((current) => current.map((email) => (email.position === position ? { ...email, body } : email)));
  };

  const submit = (withCorrection: boolean): void => {
    const corrected = withCorrection
      ? drafts.filter((draft, index) => draft.body.trim() && draft.body !== emails[index]?.body)
      : [];
    onSubmit({
      reason: reason.trim() || undefined,
      correctedEmails: corrected.length ? corrected : undefined,
    });
  };

  return (
    <div
      ref={containerRef}
      role="dialog"
      aria-label={t('feedback.reasonPrompt')}
      className="absolute z-20 mt-2 w-[min(28rem,calc(100vw-3rem))] rounded-panel border border-brand-border bg-surface-card p-4 shadow-popover"
    >
      {isSuperadmin && (
        <div className="mb-3">
          {/* The shared group selector (2026-09-07). This was two buttons with
              their own inline pressed/unpressed styling — a fifth drawing of a
              control the app already has one recipe for, and the only one of them
              with no roving tabindex. Base UI hands back an array even with
              `multiple: false`, and pressing the pressed half empties it, hence
              the guard. */}
          <ToggleGroup
            value={[tab]}
            onValueChange={(next) => {
              const picked = next[0];
              if (picked === 'feedback' || picked === 'correction') setTab(picked);
            }}
            aria-label={t('feedback.reasonPrompt')}
          >
            {(['feedback', 'correction'] as const).map((name) => (
              <ToggleGroupItem key={name} value={name}>
                {t(`feedback.tabs.${name}`)}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
      )}

      {tab === 'feedback' || !isSuperadmin ? (
        <div className="space-y-2">
          <p id={`${promptId}-reason`} className="text-label text-content-secondary">{t('feedback.reasonPrompt')}</p>
          <input
            autoFocus
            aria-labelledby={`${promptId}-reason`}
            className={`w-full ${inputClass}`}
            placeholder={t('feedback.reasonPlaceholder')}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') submit(isSuperadmin);
            }}
          />
          <div className="flex gap-2">
            <Button size="sm" onClick={() => submit(isSuperadmin)}>
              {t('feedback.submitReason')}
            </Button>
            {/* Skipping still records the dislike — the verdict matters more
                than the explanation, and forcing one would cost us both. */}
            <Button variant="quiet" size="sm" onClick={() => onSubmit({})}>
              {t('feedback.skipReason')}
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-label text-content-secondary">{t('feedback.correctionHint')}</p>
          <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
            {drafts.map((email) => (
              <div key={email.position} className="space-y-1">
                {drafts.length > 1 && (
                  <p className="text-caption font-semibold text-content-muted">
                    {t('sequencePreview.emailLabel', { index: email.position })}
                    {email.subject ? ` · ${email.subject}` : ''}
                  </p>
                )}
                {/* Prefilled with what was generated so a rewrite is an edit,
                    not a retype — an empty box gets skipped. */}
                <textarea
                  aria-label={t('sequencePreview.emailLabel', { index: email.position })}
                  className={`w-full ${inputClass} min-h-28 font-sans`}
                  value={email.body}
                  onChange={(e) => updateDraft(email.position, e.target.value)}
                />
              </div>
            ))}
          </div>
          <div className="flex gap-2">
            <Button size="sm" onClick={() => submit(true)}>
              {t('feedback.saveCorrection')}
            </Button>
            <Button variant="quiet" size="sm" onClick={onClose}>
              {t('feedback.cancel')}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
