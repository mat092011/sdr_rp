import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { campaignApi } from '../../api/gateway';
import type { Campaign, CampaignQuestion } from '../../types';
import { AssistantMessage } from './components/AssistantMessage';
import { UserMessage } from './components/UserMessage';
import { ChoiceQuestion } from './components/ChoiceQuestion';

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export function CampaignChatPage() {
  const { t } = useTranslation('campaigns');
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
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
            content: `Hi! I'm here to help you build a sharp, targeted outreach campaign. Let's start with the basics.\n\nYou mentioned: *"${campaign.goal}"*\n\nTell me about your product — what does it do, and who does it help?`,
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
      <div className="flex items-center justify-center min-h-screen text-content-muted text-sm">
        Loading campaign…
      </div>
    );
  }

  return (
    <div className="flex h-[calc(100vh-64px)]">
      <div className="flex min-w-0 flex-1 flex-col">
      {/* Top bar */}
      <div
        style={{ borderBottom: '1px solid rgb(var(--brand-rgb) / 0.12)', background: 'rgb(var(--surface-page) / 0.8)' }}
        className="px-4 py-3 flex items-center gap-3"
      >
        <button
          onClick={() => navigate(id ? `/campaigns/${id}` : '/campaigns')}
          className="text-content-muted hover:text-content-primary transition-colors"
        >
          ←
        </button>
        <span className="text-sm font-medium text-content-primary truncate">
          {campaign?.name ?? 'Campaign'}
        </span>
        {isComplete && (
          <span className="ml-auto rounded-pill border border-success-border bg-success-surface px-2 py-0.5 text-caption text-success-on">
            {t('chat.complete.ready')}
          </span>
        )}
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-6 space-y-5 max-w-3xl w-full mx-auto">
        {messages.map((m, i) =>
          m.role === 'assistant' ? (
            <AssistantMessage key={i} content={m.content} />
          ) : (
            <UserMessage key={i} content={m.content} />
          ),
        )}

        {chatMutation.isPending && (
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
              className="rounded-xl px-4 py-3 text-sm text-content-muted"
            >
              <span className="animate-pulse">Thinking…</span>
            </div>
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
          <button
            onClick={() => navigate(`/campaigns/${id}`)}
            style={{ background: 'var(--brand-gradient)' }}
            className="self-start whitespace-nowrap rounded-control px-4 py-1.5 text-label font-semibold text-white sm:self-auto"
          >
            {t('chat.complete.backToCampaign')}
          </button>
        </div>
      )}

      {/* Input — always available so the conversation can continue, even after completion */}
      <div
        style={{ borderTop: '1px solid rgb(var(--brand-rgb) / 0.12)', background: 'rgb(var(--surface-page) / 0.9)' }}
        className="px-4 py-3"
      >
        <div className="max-w-3xl mx-auto flex gap-3 items-end">
          <textarea
            ref={textareaRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={pendingQuestion ? t('chat.composer.placeholderWithQuestion') : t('chat.composer.placeholderDefault')}
            rows={2}
            className="flex-1 resize-none rounded-card border border-brand-border bg-surface-input/70 px-4 py-3 text-label text-content-primary outline-hidden transition-colors placeholder-content-faint focus:border-brand"
          />
          <button
            onClick={() => handleSend()}
            disabled={!input.trim() || chatMutation.isPending}
            aria-label="Send message"
            title="Send message"
            style={{ background: 'var(--brand-gradient)' }}
            className="px-4 py-3 rounded-xl text-white disabled:opacity-40 transition-opacity shrink-0"
          >
            <svg aria-hidden="true" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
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
          <h3 className="mb-2 mt-5 text-caption font-semibold uppercase tracking-wide text-content-muted">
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
