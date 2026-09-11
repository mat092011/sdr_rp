import { useState, useEffect, useRef } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { campaignApi } from '../../api/gateway';
import type { Campaign, CampaignQuestion } from '../../types';
import { AssistantAvatar, AssistantMessage } from './components/AssistantMessage';
import { Button, buttonClass, Spinner } from '../../components/ui';
import { inputClass } from '../../lib/styles';
import { useTenant } from '../../contexts/TenantContext';
import { APP_HEADER_HEIGHT } from '../../components/layout/AppHeader';
import { DEMO_BANNER_HEIGHT } from '../../components/DemoBanner';
import { UserMessage } from './components/UserMessage';
import { ChoiceQuestion } from './components/ChoiceQuestion';

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export function CampaignChatPage() {
  const { t } = useTranslation('campaigns');
  const { id } = useParams<{ id: string }>();
  const { isDemo } = useTenant();
  const lastSentRef = useRef('');
  const queryClient = useQueryClient();
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isComplete, setIsComplete] = useState(false);
  const [pendingQuestion, setPendingQuestion] = useState<CampaignQuestion | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const { data: campaign, isLoading } = useQuery({
    queryKey: ['campaign', id],
    queryFn: () => campaignApi.get(id!),
    enabled: !!id,
  });

  // Hydrate messages from stored chat history
  useEffect(() => {
    if (campaign) {
      setMessages(campaign.chatHistory);
      if (campaign.summary) setIsComplete(true);

      // Greet on first load with no history
      if (campaign.chatHistory.length === 0) {
        setMessages([
          {
            role: 'assistant',
            // Was a hard-coded English paragraph opening the conversation in all four locales.
            content: t('chat.greeting', { goal: campaign.goal ?? '' }),
          },
        ]);
      }
    }
    // Re-hydrate only when the campaign id changes; depending on the whole
    // `campaign` object would reset the chat on every background refetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [campaign?.id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const chatMutation = useMutation({
    mutationFn: (message: string) => campaignApi.chat({ campaignId: id!, message }),
    onSuccess: (res) => {
      setMessages((prev) => [...prev, { role: 'assistant', content: res.reply }]);
      setIsComplete(res.isComplete);
      setPendingQuestion(res.isComplete ? null : res.question ?? null);
      // Refetched after *every* reply, not only on completion: the side panel reports what the
      // conversation has established, and a panel that only updates at the end is not reporting
      // progress. The hydrate effect keys on `campaign.id`, so a refetch cannot reset the thread.
      void queryClient.invalidateQueries({ queryKey: ['campaign', id] });
      if (res.isComplete) {
        void queryClient.invalidateQueries({ queryKey: ['campaigns'] });
      }
      if (res.campaignName) {
        void queryClient.invalidateQueries({ queryKey: ['campaigns'] });
      }
    },
  });

  const handleSend = (textArg?: string) => {
    const text = (textArg ?? input).trim();
    if (!text || chatMutation.isPending) return;
    if (textArg === undefined) setInput('');
    setPendingQuestion(null);
    setMessages((prev) => [...prev, { role: 'user', content: text }]);
    lastSentRef.current = text;
    chatMutation.mutate(text);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  if (isLoading) {
    return (
      <div role="status" className="flex items-center justify-center gap-3 py-24 text-label text-content-muted">
        <Spinner size="sm" className="size-4" />
        {t('chat.loading')}
      </div>
    );
  }

  return (
    // `dvh`, and the demo banner subtracted: `100vh` on a phone includes the browser's own toolbar,
    // so the composer sat under it, and a demo workspace lost another 36px off the bottom.
    <div className="flex" style={{ height: `calc(100dvh - ${isDemo ? APP_HEADER_HEIGHT + DEMO_BANNER_HEIGHT : APP_HEADER_HEIGHT}px)` }}>
      <div className="flex min-w-0 flex-1 flex-col">
      {/* Top bar */}
      <div className="flex items-center gap-2 border-b border-brand-border bg-surface-page/80 px-3 py-2.5">
        {/* The back control was a bare "←" character with no accessible name. */}
        <Link
          to={id ? `/campaigns/${id}` : '/campaigns'}
          aria-label={t('chat.complete.backToCampaign')}
          title={t('chat.complete.backToCampaign')}
          className="flex size-9 shrink-0 items-center justify-center rounded-control text-content-muted transition-colors hover:bg-brand-surface hover:text-content-primary"
        >
          <svg className="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
        </Link>
        <h1 className="min-w-0 truncate text-body font-semibold text-content-primary">
          {campaign?.name ?? t('chat.fallbackTitle')}
        </h1>
        {isComplete && (
          <span className="ml-auto rounded-pill border border-success-border bg-success-surface px-2 py-0.5 text-caption text-success-on">
            {t('chat.complete.ready')}
          </span>
        )}
      </div>

      {/* Messages */}
      <div role="log" aria-live="polite" aria-relevant="additions" className="mx-auto w-full max-w-3xl flex-1 space-y-5 overflow-y-auto px-4 py-6">
        {messages.map((m, i) =>
          m.role === 'assistant' ? (
            <AssistantMessage key={i} content={m.content} />
          ) : (
            <UserMessage key={i} content={m.content} />
          ),
        )}

        {chatMutation.isPending && (
          <div className="flex gap-3" role="status">
            <AssistantAvatar />
            <div className="flex items-center gap-1.5 rounded-card border border-brand-border bg-brand-surface px-4 py-3 text-label text-content-muted">
              {/* Three dots breathing in sequence: the one moment in the chat that is waiting, so it
                  is the one that moves. The word is kept for assistive tech. */}
              <span className="sr-only">{t('chat.thinking')}</span>
              {[0, 1, 2].map((dot) => (
                <span
                  key={dot}
                  aria-hidden="true"
                  className="size-1.5 animate-pulse rounded-pill bg-content-muted"
                  style={{ animationDelay: `calc(var(--dur-base) * ${dot})` }}
                />
              ))}
            </div>
          </div>
        )}

        {chatMutation.isError && !chatMutation.isPending && (
          <div role="alert" className="ml-10 flex flex-wrap items-center gap-3 rounded-card border border-danger-border bg-danger-surface px-4 py-3">
            <p className="text-label text-danger-on">{t('chat.failed')}</p>
            {lastSentRef.current && (
              <Button variant="danger" size="sm" onClick={() => chatMutation.mutate(lastSentRef.current)}>
                {t('chat.retry')}
              </Button>
            )}
          </div>
        )}

        {pendingQuestion && !isComplete && !chatMutation.isPending && (
          <ChoiceQuestion
            question={pendingQuestion}
            onSubmit={(msg) => handleSend(msg)}
          />
        )}

        <div ref={bottomRef} />
      </div>

      {/* Context-ready strip — non-blocking: the campaign is already active, the user can
          keep refining below or jump back to the campaign. */}
      {isComplete && (
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-2 border-t border-success-border bg-success-surface px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-label text-success-on">
            {t('chat.complete.banner')}
          </p>
          <Link to={`/campaigns/${id}`} className={buttonClass({ size: 'sm', className: 'self-start sm:self-auto' })}>
            {t('chat.complete.backToCampaign')}
          </Link>
        </div>
      )}

      {/* Input — always available so the conversation can continue, even after completion */}
      <div className="border-t border-brand-border bg-surface-page/90 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="max-w-3xl mx-auto flex gap-3 items-end">
          <textarea
            ref={textareaRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={pendingQuestion ? t('chat.composer.placeholderWithQuestion') : t('chat.composer.placeholderDefault')}
            rows={2}
            aria-label={t('chat.send')}
            className={`flex-1 resize-none ${inputClass}`}
          />
          <button
            onClick={() => handleSend()}
            disabled={!input.trim() || chatMutation.isPending}
            aria-label={t('chat.send')}
            title={t('chat.send')}
            className={buttonClass({ size: 'icon' })}
          >
            {/* A paper plane pointing along the direction of travel. The old glyph was the same
                arrowhead rotated upright, and on a filled square it read as a warning triangle. */}
            <svg aria-hidden="true" className="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
              <path d="M22 2 11 13" />
              <path d="m22 2-7 20-4-9-9-4Z" />
            </svg>
          </button>
        </div>
      </div>
      </div>

      <EstablishedPanel campaign={campaign} />
    </div>
  );
}

/**
 * What the conversation has established so far (A7).
 *
 * The chat's whole purpose is to fill in a campaign brief, and until now the only way to see whether
 * it had worked was to leave the chat and read the campaign. The panel lists the same fields the
 * brief holds, filled ones first with their values, unfilled ones after as a plain list of what is
 * still missing — so "what do I still need to tell it" is answerable without asking it.
 *
 * Hidden below `lg`. On a phone the thread is the screen, and a panel stacked above it would push
 * the conversation off it; the campaign page is one tap away and shows the same brief.
 */
function EstablishedPanel({ campaign }: { campaign: Campaign | undefined }) {
  const { t } = useTranslation('campaigns');
  if (!campaign) return null;

  const ctx = campaign.context;
  const list = (values: string[] | undefined) => (values ?? []).filter(Boolean).join(', ');

  const fields: { key: string; value: string }[] = [
    { key: 'goal', value: campaign.goal ?? '' },
    { key: 'productName', value: ctx.productName ?? '' },
    { key: 'productDescription', value: ctx.productDescription ?? '' },
    { key: 'painPoints', value: list(ctx.painPoints) },
    { key: 'industries', value: list(ctx.icp?.industries) },
    { key: 'titles', value: list(ctx.icp?.titles) },
    { key: 'companySizes', value: list(ctx.icp?.companySizes) },
  ];

  const known = fields.filter((f) => f.value.trim().length > 0);
  const missing = fields.filter((f) => f.value.trim().length === 0);

  return (
    <aside className="hidden w-72 shrink-0 overflow-y-auto border-l border-brand-border bg-surface-card/40 px-4 py-5 lg:block">
      <h2 className="mb-3 text-label font-semibold text-content-primary">{t('chat.established.title')}</h2>

      {known.length === 0 ? (
        <p className="text-caption text-content-muted">{t('chat.established.empty')}</p>
      ) : (
        <dl className="space-y-3">
          {known.map((field) => (
            <div key={field.key}>
              <dt className="text-caption text-content-muted">{t(`chat.established.fields.${field.key}`)}</dt>
              <dd className="mt-0.5 text-caption text-content-secondary">{field.value}</dd>
            </div>
          ))}
        </dl>
      )}

      {missing.length > 0 && (
        <>
          <h3 className="mb-2 mt-5 text-caption font-semibold text-content-secondary">
            {t('chat.established.stillNeeded')}
          </h3>
          <ul className="space-y-1">
            {missing.map((field) => (
              <li key={field.key} className="text-caption text-content-muted">
                {t(`chat.established.fields.${field.key}`)}
              </li>
            ))}
          </ul>
        </>
      )}
    </aside>
  );
}
