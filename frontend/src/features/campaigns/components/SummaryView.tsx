export function SummaryView({ summary }: { summary: string }) {
  const lines = summary.split('\n');
  return (
    <div className="space-y-1 text-sm text-content-secondary leading-relaxed">
      {lines.map((line, i) => {
        if (line.startsWith('## ')) return <p key={i} className="font-bold text-content-primary text-base mt-4 mb-1 first:mt-0">{line.slice(3)}</p>;
        if (line.startsWith('# ')) return <p key={i} className="font-bold text-content-primary text-lg mt-4 mb-1 first:mt-0">{line.slice(2)}</p>;
        if (line.startsWith('- ') || line.startsWith('* ')) return <p key={i} className="pl-3 before:content-['•'] before:mr-2 before:text-brand">{line.slice(2)}</p>;
        if (line === '') return <div key={i} className="h-1.5" />;
        return <p key={i}>{line}</p>;
      })}
    </div>
  );
}
