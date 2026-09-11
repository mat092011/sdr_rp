import { useId, useState } from 'react';
import { Button, buttonClass } from '../../../components/ui';
import { inputClass } from '../../../lib/styles';
import { useTranslation } from 'react-i18next';
import type { CampaignQuestion } from '../../../types';

interface Props {
  question: CampaignQuestion;
  disabled?: boolean;
  onSubmit: (message: string) => void;
}

/**
 * Choices as toggle chips. They were buttons carrying inline pressed and unpressed colours and
 * announcing no state; a selected chip is `aria-pressed` now and the shared toggle look reads that
 * attribute, so the picture and what a screen reader hears cannot disagree. The tick and the remove
 * cross were `✓` and `×` characters, which change size and weight with every fallback font the four
 * locales reach.
 */
const CHIP = buttonClass({ variant: 'toggle', size: 'sm', pill: true });

function Tick() {
  return (
    <svg className="size-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
    </svg>
  );
}

export function ChoiceQuestion({ question, disabled, onSubmit }: Props) {
  const { t } = useTranslation('campaigns');
  const [selected, setSelected] = useState<string[]>([]);
  const [customChips, setCustomChips] = useState<string[]>([]);
  const [draft, setDraft] = useState('');
  const promptId = useId();

  const isMulti = question.kind === 'multi';

  const toggle = (choice: string) => {
    if (disabled) return;
    if (isMulti) {
      setSelected((prev) =>
        prev.includes(choice) ? prev.filter((c) => c !== choice) : [...prev, choice],
      );
    } else {
      setSelected([choice]);
      setCustomChips([]);
    }
  };

  const addCustom = () => {
    const v = draft.trim();
    if (!v) return;
    if (isMulti) {
      if (![...selected, ...customChips].includes(v)) setCustomChips((prev) => [...prev, v]);
    } else {
      setSelected([v]);
      setCustomChips([]);
    }
    setDraft('');
  };

  const removeCustom = (v: string) => {
    setCustomChips((prev) => prev.filter((c) => c !== v));
  };

  const total = selected.length + customChips.length;
  const canSend = !disabled && total >= 1;

  const handleSend = () => {
    if (!canSend) return;
    const all = isMulti ? [...selected, ...customChips] : selected;
    onSubmit(all.join(', '));
  };

  return (
    <div className="ml-10 rounded-card border border-brand-border bg-surface-card/60 p-3">
      <p id={promptId} className="mb-2 text-caption font-medium text-content-secondary">
        {isMulti ? t('chat.choice.selectMulti') : t('chat.choice.selectSingle')}
      </p>

      <div role="group" aria-labelledby={promptId} className="mb-3 flex flex-wrap gap-1.5">
        {question.choices.map((choice) => {
          const isSelected = selected.includes(choice);
          return (
            <button
              key={choice}
              type="button"
              onClick={() => toggle(choice)}
              disabled={disabled}
              aria-pressed={isSelected}
              className={CHIP}
            >
              {isSelected && <Tick />}
              {choice}
            </button>
          );
        })}
        {customChips.map((c) => (
          <span key={c} className="inline-flex h-8 items-center gap-1.5 rounded-pill border border-brand/60 bg-brand-surface pl-3 pr-1 text-label font-medium text-brand-on">
            <Tick />
            {c}
            <button
              type="button"
              onClick={() => removeCustom(c)}
              aria-label={t('chat.removeChoice', { value: c })}
              className="flex size-6 items-center justify-center rounded-pill transition-colors hover:bg-danger-surface hover:text-danger-on"
            >
              <svg className="size-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} aria-hidden="true">
                <path strokeLinecap="round" d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </span>
        ))}
      </div>

      {question.allowCustom && (
        <div className="flex gap-2 mb-3">
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addCustom();
              }
            }}
            disabled={disabled}
            placeholder={t('chat.choice.customPlaceholder')}
            aria-label={t('chat.choice.customPlaceholder')}
            className={`min-w-0 flex-1 ${inputClass}`}
          />
          <Button variant="secondary" onClick={addCustom} disabled={disabled || !draft.trim()}>
            {t('chat.choice.addCustom')}
          </Button>
        </div>
      )}

      <div className="flex justify-end">
        <Button size="sm" onClick={handleSend} disabled={!canSend}>
          {t('chat.choice.send')}
        </Button>
      </div>
    </div>
  );
}
