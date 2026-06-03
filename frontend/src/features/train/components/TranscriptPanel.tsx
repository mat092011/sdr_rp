import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { TranscriptTurn } from '../../../types';
import { MessageBubble, Spinner } from '../../../components/ui';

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
        <Spinner size="sm" />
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
          <MessageBubble role={turn.role === 'rep' ? 'rep' : 'prospect'}>
            {turn.content}
          </MessageBubble>
        </div>
      ))}
      {streamingContent && (
        <div className="flex gap-2 flex-row">
          <MessageBubble role="prospect">
            {streamingContent}
            <span className="inline-block w-0.5 h-3.5 bg-content-muted ml-0.5 animate-pulse align-middle" />
          </MessageBubble>
        </div>
      )}
      {interimTranscript && (
        <div className="flex gap-2 flex-row-reverse">
          <MessageBubble role="rep" className="opacity-70">
            {interimTranscript}
            <span className="inline-block w-0.5 h-3.5 bg-white/70 ml-0.5 animate-pulse align-middle" />
          </MessageBubble>
        </div>
      )}
      <div ref={bottomRef} />
    </div>
  );
}
