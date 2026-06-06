import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { campaignApi } from '../../api/gateway';
import type { CampaignQuestion } from '../../types';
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
  const [confirming, setConfirming] = useState(false);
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
      if (res.isComplete) {
        void queryClient.invalidateQueries({ queryKey: ['campaign', id] });
        void queryClient.invalidateQueries({ queryKey: ['campaigns'] });
      }
      if (res.campaignName) {
        void queryClient.invalidateQueries({ queryKey: ['campaigns'] });
      }
    },
  });

  const confirmMutation = useMutation({
    mutationFn: () =>
      campaignApi.update(id!, {
        status: 'confirmed',
        confirmedAt: new Date().toISOString(),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['campaign', id] });
      navigate(`/campaigns/${id}`);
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
    <div className="flex flex-col h-[calc(100vh-64px)]">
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
          <span className="ml-auto text-xs text-[#00c875] bg-[rgba(0,200,117,0.12)] px-2 py-0.5 rounded-full">
            Ready to confirm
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

      {/* Confirm banner */}
      {isComplete && (
        <div
          style={{ borderTop: '1px solid rgba(0,200,117,0.2)', background: 'rgba(0,200,117,0.06)' }}
          className="px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 max-w-3xl w-full mx-auto"
        >
          <p className="text-sm text-[#00c875]">
            Campaign context complete — confirm to lock it in.
          </p>
          <button
            onClick={() => { setConfirming(true); confirmMutation.mutate(); }}
            disabled={confirming}
            style={{ background: 'linear-gradient(135deg, #00a060, #00c875)' }}
            className="px-4 py-1.5 rounded-lg text-sm font-semibold text-white disabled:opacity-60 whitespace-nowrap self-start sm:self-auto"
          >
            {confirming ? 'Confirming…' : 'Confirm campaign'}
          </button>
        </div>
      )}

      {/* Input */}
      {!isComplete && (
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
              style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgb(var(--brand-rgb) / 0.2)' }}
              className="flex-1 rounded-xl px-4 py-3 text-sm text-content-primary placeholder-content-faint resize-none outline-none focus:border-brand-400/50 transition-colors"
            />
            <button
              onClick={() => handleSend()}
              disabled={!input.trim() || chatMutation.isPending}
              aria-label="Send message"
              title="Send message"
              style={{ background: 'var(--brand-gradient)' }}
              className="px-4 py-3 rounded-xl text-white disabled:opacity-40 transition-opacity flex-shrink-0"
            >
              <svg aria-hidden="true" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
              </svg>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
