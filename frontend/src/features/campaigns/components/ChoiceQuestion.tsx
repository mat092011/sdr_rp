import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { CampaignQuestion } from '../../../types';

interface Props {
  question: CampaignQuestion;
  disabled?: boolean;
  onSubmit: (message: string) => void;
}

const CHIP_BASE =
  'text-xs px-3 py-1.5 rounded-full border transition-colors flex items-center gap-1 cursor-pointer select-none';

const CHIP_UNSELECTED = {
  background: 'rgb(var(--brand-rgb) / 0.10)',
  border: '1px solid rgb(var(--brand-rgb) / 0.20)',
  color: 'rgb(var(--text-muted))',
};

const CHIP_SELECTED = {
  background: 'rgb(var(--brand-rgb) / 0.35)',
  border: '1px solid rgb(var(--brand-rgb) / 0.55)',
  color: 'rgb(var(--text-primary))',
};

export function ChoiceQuestion({ question, disabled, onSubmit }: Props) {
  const { t } = useTranslation('campaigns');
  const [selected, setSelected] = useState<string[]>([]);
  const [customChips, setCustomChips] = useState<string[]>([]);
  const [draft, setDraft] = useState('');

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
    <div
      style={{ background: 'rgb(var(--brand-rgb) / 0.05)', border: '1px solid rgb(var(--brand-rgb) / 0.15)' }}
      className="rounded-xl p-3 ml-10"
    >
      <p className="text-xs text-content-muted uppercase tracking-wide mb-2">
        {isMulti ? t('chat.choice.selectMulti') : t('chat.choice.selectSingle')}
      </p>

      <div className="flex flex-wrap gap-1.5 mb-3">
        {question.choices.map((choice) => {
          const isSelected = selected.includes(choice);
          return (
            <button
              key={choice}
              type="button"
              onClick={() => toggle(choice)}
              disabled={disabled}
              style={isSelected ? CHIP_SELECTED : CHIP_UNSELECTED}
              className={CHIP_BASE}
            >
              {isSelected && <span aria-hidden="true">✓</span>}
              {choice}
            </button>
          );
        })}
        {customChips.map((c) => (
          <span
            key={c}
            style={CHIP_SELECTED}
            className={CHIP_BASE}
          >
            <span aria-hidden="true">✓</span>
            {c}
            <button
              type="button"
              onClick={() => removeCustom(c)}
              aria-label={`Remove ${c}`}
              className="ml-1 hover:text-red-400 leading-none"
            >
              <span aria-hidden="true">×</span>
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
            style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgb(var(--brand-rgb) / 0.18)' }}
            className="flex-1 rounded-lg px-3 py-1.5 text-sm text-content-primary placeholder-content-faint outline-none focus:border-brand-400/[45%] transition-colors"
          />
          <button
            type="button"
            onClick={addCustom}
            disabled={disabled || !draft.trim()}
            className="px-3 py-1.5 text-xs text-content-muted hover:text-content-primary border border-brand-400/20 rounded-lg transition-colors disabled:opacity-40"
          >
            {t('chat.choice.addCustom')}
          </button>
        </div>
      )}

      <div className="flex justify-end">
        <button
          type="button"
          onClick={handleSend}
          disabled={!canSend}
          style={{ background: 'var(--brand-gradient)' }}
          className="px-4 py-1.5 rounded-lg text-sm font-semibold text-white disabled:opacity-40 transition-opacity"
        >
          {t('chat.choice.send')}
        </button>
      </div>
    </div>
  );
}
