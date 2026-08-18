import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { TranscriptTurn } from '../../../types';
import type { InterimTranscript } from '../useAudioRecorder';
import { MessageBubble, Spinner } from '../../../components/ui';

export function TranscriptPanel({
  transcript,
  streamingContent,
  interimTranscript,
  variant = 'bubbles',
  prospectName,
}: {
  transcript: TranscriptTurn[];
  streamingContent?: string;
  interimTranscript?: InterimTranscript;
  variant?: 'bubbles' | 'captions';
  prospectName?: string;
}) {
  const { t } = useTranslation('train');
  const bottomRef = useRef<HTMLDivElement>(null);

  const settled = interimTranscript?.settled ?? '';
  const pending = interimTranscript?.pending ?? '';
  const hasInterim = settled.length > 0 || pending.length > 0;

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'auto' });
  }, [transcript.length, streamingContent, settled, pending]);

  if (transcript.length === 0 && !streamingContent && !hasInterim) {
    return (
      <div className="flex-1 flex items-center justify-center gap-2 text-sm text-brand py-8">
        <Spinner size="sm" />
        {t('session.connecting')}
      </div>
    );
  }

  if (variant === 'captions') {
    return (
      <div className="flex-1 overflow-y-auto space-y-2 p-4">
        {transcript.map((turn, i) => (
          <div key={`${turn.timestamp}-${turn.role}-${i}`} className="text-left">
            <div className="mb-0.5 text-[10px] font-semibold uppercase tracking-wide text-content-faint">
              {turn.role === 'rep' ? t('session.you') : prospectName}
            </div>
            <p className="text-sm leading-relaxed text-content-primary">{turn.content}</p>
          </div>
        ))}
        {streamingContent && (
          <div className="text-left">
            <div className="mb-0.5 text-[10px] font-semibold uppercase tracking-wide text-content-faint">
              {prospectName}
            </div>
            <p className="text-sm leading-relaxed text-content-primary">
              {streamingContent}
              <span className="inline-block w-0.5 h-3.5 bg-content-muted ml-0.5 animate-pulse align-middle" />
            </p>
          </div>
        )}
        <div ref={bottomRef} />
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
      {/* Settled text solid, in-flight text faint. Deepgram delivers interims in bursts separated by
          stalls of up to three seconds and rewrites each segment when it settles it, so a single
          uniform line reads as text mutating at random. Split, the same stream reads as a tail
          catching up — which is what it is. The stalls are the provider's and stay. */}
      {hasInterim && (
        <div className="flex gap-2 flex-row-reverse">
          <MessageBubble role="rep">
            {settled}
            {settled && pending ? ' ' : ''}
            {pending && <span className="opacity-60">{pending}</span>}
            <span className="inline-block w-0.5 h-3.5 bg-white/70 ml-0.5 animate-pulse align-middle" />
          </MessageBubble>
        </div>
      )}
      <div ref={bottomRef} />
    </div>
  );
}
