import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { inputStyle } from '../../lib/styles';

interface AssistantInputProps {
  onSend: (text: string) => void;
  disabled: boolean;
  autoFocus: boolean;
}

export function AssistantInput({ onSend, disabled, autoFocus }: AssistantInputProps) {
  const { t } = useTranslation('assistant');
  const inputRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);

  const submit = () => {
    const value = text.trim();
    if (!value || disabled) return;
    setText('');
    onSend(value);
  };

  return (
    <div className="flex w-full max-w-2xl gap-2 px-2">
      <input
        ref={inputRef}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); submit(); } }}
        placeholder={t('input.placeholder')}
        disabled={disabled}
        style={inputStyle}
        className="min-w-0 flex-1 rounded-lg px-3 py-2 text-sm placeholder:text-content-faint focus:outline-hidden focus:ring-2 focus:ring-brand-600 disabled:opacity-60"
      />
      <button type="button" onClick={submit} disabled={disabled || !text.trim()} className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50">
        {t('input.send')}
      </button>
    </div>
  );
}
