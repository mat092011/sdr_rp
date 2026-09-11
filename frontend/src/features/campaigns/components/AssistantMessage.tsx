/**
 * The assistant's mark beside its messages. Its own export so the "thinking" row in the chat draws
 * exactly the same one rather than a copy of the markup.
 */
export function AssistantAvatar() {
  return (
    <div
      aria-hidden="true"
      className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-control text-white [background:var(--action-gradient)]"
    >
      <svg className="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
      </svg>
    </div>
  );
}

/**
 * One assistant turn, with the little markdown the campaign chat actually emits.
 *
 * List items were paragraphs with a `•` glued on through `before:content` in `text-brand` — the brand
 * fill as a text colour, 3.8:1 on the light card. They are a real list now, which a screen reader
 * announces as one, with a drawn marker.
 */
export function AssistantMessage({ content }: { content: string }) {
  const lines = content.split('\n');
  return (
    <div className="flex gap-3">
      <AssistantAvatar />
      <div className="min-w-0 flex-1 rounded-card border border-brand-border bg-brand-surface px-4 py-3 text-label leading-relaxed text-content-secondary">
        {lines.map((line, i) => {
          if (line.startsWith('## ')) return <p key={i} className="mt-3 mb-1 font-semibold text-content-primary first:mt-0">{line.slice(3)}</p>;
          if (line.startsWith('# ')) return <p key={i} className="mt-3 mb-1 text-body font-semibold text-content-primary first:mt-0">{line.slice(2)}</p>;
          if (line.startsWith('- ') || line.startsWith('* '))
            return (
              <p key={i} className="flex gap-2.5 pl-1">
                <span aria-hidden="true" className="mt-[0.55em] size-1.5 shrink-0 rounded-pill bg-brand-on/70" />
                <span className="min-w-0">{line.slice(2)}</span>
              </p>
            );
          if (line.startsWith('**') && line.endsWith('**')) return <p key={i} className="font-semibold text-content-primary">{line.slice(2, -2)}</p>;
          if (line === '') return <div key={i} className="h-2" />;
          return <p key={i} className="wrap-break-word">{line}</p>;
        })}
      </div>
    </div>
  );
}
