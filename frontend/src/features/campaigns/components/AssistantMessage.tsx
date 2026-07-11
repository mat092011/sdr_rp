export function AssistantMessage({ content }: { content: string }) {
  // Render simple markdown-like formatting for the final summary
  const lines = content.split('\n');
  return (
    <div className="flex gap-3">
      <div
        style={{ background: 'var(--brand-gradient)', flexShrink: 0 }}
        className="w-7 h-7 rounded-lg flex items-center justify-center mt-0.5"
      >
        <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
        </svg>
      </div>
      <div
        style={{ background: 'rgb(var(--brand-rgb) / 0.08)', border: '1px solid rgb(var(--brand-rgb) / 0.15)' }}
        className="flex-1 rounded-xl px-4 py-3 text-sm text-content-secondary leading-relaxed"
      >
        {lines.map((line, i) => {
          if (line.startsWith('## ')) return <p key={i} className="font-bold text-content-primary mt-3 mb-1 first:mt-0">{line.slice(3)}</p>;
          if (line.startsWith('# ')) return <p key={i} className="font-bold text-content-primary text-base mt-3 mb-1 first:mt-0">{line.slice(2)}</p>;
          if (line.startsWith('- ') || line.startsWith('* ')) return <p key={i} className="pl-3 before:content-['•'] before:mr-2 before:text-brand">{line.slice(2)}</p>;
          if (line.startsWith('**') && line.endsWith('**')) return <p key={i} className="font-semibold text-content-primary">{line.slice(2, -2)}</p>;
          if (line === '') return <div key={i} className="h-2" />;
          return <p key={i}>{line}</p>;
        })}
      </div>
    </div>
  );
}
