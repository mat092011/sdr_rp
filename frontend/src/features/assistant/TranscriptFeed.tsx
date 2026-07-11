import { useEffect, useRef } from 'react';
import type { AssistantTranscriptEntry } from './store';

export function TranscriptFeed({ entries }: { entries: AssistantTranscriptEntry[] }) {
  const bottomRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [entries]);

  return (
    <div className="w-full max-w-2xl max-h-[40vh] overflow-y-auto space-y-3 px-2" aria-live="polite">
      {entries.map((entry) => (
        <div key={entry.id} className={`flex ${entry.role === 'user' ? 'justify-end' : 'justify-start'}`}>
          <div className={`max-w-[80%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${entry.role === 'user' ? 'bg-brand-600 text-white rounded-br-md' : 'bg-surface-card/70 border border-brand/15 text-content-primary rounded-bl-md'} ${entry.final ? '' : 'opacity-70'}`}>
            {entry.text}
          </div>
        </div>
      ))}
      <div ref={bottomRef} />
    </div>
  );
}
