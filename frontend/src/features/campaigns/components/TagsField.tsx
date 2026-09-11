import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../components/ui';
import { inputClass } from '../../../lib/styles';

/**
 * A list-valued field of the campaign brief: chips, and an input that adds one.
 *
 * Its placeholder, its "Add" button and every "Remove tag" label were English on a four-locale
 * screen, and the remove control was a `×` character with a red palette hover that ignored the theme.
 */
export function TagsField({
  label,
  tags,
  onChange,
}: {
  label: string;
  tags: string[];
  onChange: (v: string[]) => void;
}) {
  const { t } = useTranslation('campaigns');
  const [draft, setDraft] = useState('');
  const id = useId();

  const addTag = () => {
    const value = draft.trim();
    if (value && !tags.includes(value)) onChange([...tags, value]);
    setDraft('');
  };

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-label font-medium text-content-secondary">
        {label}
      </label>
      {tags.length > 0 && (
        <ul className="mb-2 flex flex-wrap gap-1.5">
          {tags.map((tag) => (
            <li
              key={tag}
              className="inline-flex h-7 items-center gap-1 rounded-pill border border-brand-border bg-brand-surface pl-2.5 pr-1 text-caption font-medium text-content-secondary"
            >
              {tag}
              <button
                type="button"
                onClick={() => onChange(tags.filter((x) => x !== tag))}
                aria-label={t('detail.tags.remove', { value: tag })}
                title={t('detail.tags.remove', { value: tag })}
                className="flex size-5 items-center justify-center rounded-pill transition-colors hover:bg-danger-surface hover:text-danger-on"
              >
                <svg className="size-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} aria-hidden="true">
                  <path strokeLinecap="round" d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-2">
        <input
          id={id}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              addTag();
            }
          }}
          placeholder={t('detail.tags.placeholder')}
          className={`min-w-0 flex-1 ${inputClass}`}
        />
        <Button variant="secondary" onClick={addTag} disabled={!draft.trim()}>
          {t('detail.tags.add')}
        </Button>
      </div>
    </div>
  );
}
