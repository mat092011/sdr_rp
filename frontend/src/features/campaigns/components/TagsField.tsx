import { useState } from 'react';

export function TagsField({
  label,
  tags,
  onChange,
}: {
  label: string;
  tags: string[];
  onChange: (v: string[]) => void;
}) {
  const [draft, setDraft] = useState('');

  const addTag = () => {
    const t = draft.trim();
    if (t && !tags.includes(t)) onChange([...tags, t]);
    setDraft('');
  };

  return (
    <div>
      <label className="text-xs font-medium text-content-muted uppercase tracking-wide block mb-1">
        {label}
      </label>
      <div className="flex flex-wrap gap-1.5 mb-2">
        {tags.map((t) => (
          <span
            key={t}
            style={{ background: 'rgb(var(--brand-rgb) / 0.15)', border: '1px solid rgb(var(--brand-rgb) / 0.25)' }}
            className="text-xs text-content-muted px-2 py-0.5 rounded-full flex items-center gap-1"
          >
            {t}
            <button
              onClick={() => onChange(tags.filter((x) => x !== t))}
              aria-label={`Remove tag ${t}`}
              title={`Remove tag ${t}`}
              className="hover:text-red-400 transition-colors leading-none"
            >
              <span aria-hidden="true">×</span>
            </button>
          </span>
        ))}
      </div>
      <div className="flex gap-2">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addTag(); } }}
          placeholder="Add and press Enter"
          style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgb(var(--brand-rgb) / 0.18)' }}
          className="flex-1 rounded-lg px-3 py-1.5 text-sm text-content-primary placeholder-content-faint outline-none focus:border-brand-400/[45%] transition-colors"
        />
        <button
          onClick={addTag}
          className="px-3 py-1.5 text-xs text-content-muted hover:text-content-primary border border-brand-400/20 rounded-lg transition-colors"
        >
          Add
        </button>
      </div>
    </div>
  );
}
