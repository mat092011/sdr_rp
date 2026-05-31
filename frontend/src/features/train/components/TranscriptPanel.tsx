import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { TranscriptTurn } from '../../../types';

export function TranscriptPanel({
  transcript,
  streamingContent,
  interimTranscript,
}: {
  transcript: TranscriptTurn[];
  streamingContent?: string;
  interimTranscript?: string;
}) {
  const { t } = useTranslation('train');
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'auto' });
  }, [transcript.length, streamingContent, interimTranscript]);

  if (transcript.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center gap-2 text-sm text-brand-400 py-8">
        <span className="inline-block w-4 h-4 border-2 border-brand-400/30 border-t-brand-400 rounded-full animate-spin" />
        {t('session.connecting')}
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto space-y-3 p-4">
      {transcript.map((turn, i) => (
        <div
          key={`${turn.timestamp}-${turn.role}-${i}`}
          className={`flex gap-2 ${turn.role === 'rep' ? 'flex-row-reverse' : 'flex-row'}`}
        >
          <div
            className="max-w-[80%] px-3 py-2 rounded-xl text-sm leading-relaxed"
            style={
              turn.role === 'rep'
                ? {
                    background: 'linear-gradient(135deg, #0033e6, #00b4ff)',
                    color: '#fff',
                    borderTopRightRadius: 4,
                  }
                : {
                    background: 'rgb(var(--brand-rgb) / 0.12)',
                    border: '1px solid rgb(var(--brand-rgb) / 0.2)',
                    color: '#b9cdff',
                    borderTopLeftRadius: 4,
                  }
            }
          >
            {turn.content}
          </div>
        </div>
      ))}
      {streamingContent && (
        <div className="flex gap-2 flex-row">
          <div
            className="max-w-[80%] px-3 py-2 rounded-xl text-sm leading-relaxed"
            style={{
              background: 'rgb(var(--brand-rgb) / 0.12)',
              border: '1px solid rgb(var(--brand-rgb) / 0.2)',
              color: '#b9cdff',
              borderTopLeftRadius: 4,
            }}
          >
            {streamingContent}
            <span className="inline-block w-0.5 h-3.5 bg-[#85a8ff] ml-0.5 animate-pulse align-middle" />
          </div>
        </div>
      )}
      {interimTranscript && (
        <div className="flex gap-2 flex-row-reverse">
          <div
            className="max-w-[80%] px-3 py-2 rounded-xl text-sm leading-relaxed opacity-70"
            style={{
              background: 'linear-gradient(135deg, #0033e6, #00b4ff)',
              color: '#fff',
              borderTopRightRadius: 4,
            }}
          >
            {interimTranscript}
            <span className="inline-block w-0.5 h-3.5 bg-white/70 ml-0.5 animate-pulse align-middle" />
          </div>
        </div>
      )}
      <div ref={bottomRef} />
    </div>
  );
}
