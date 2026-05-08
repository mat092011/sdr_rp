import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { campaignApi } from '../../api/gateway';

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

function AssistantMessage({ content }: { content: string }) {
  // Render simple markdown-like formatting for the final summary
  const lines = content.split('\n');
  return (
    <div className="flex gap-3">
      <div
        style={{ background: 'linear-gradient(135deg, #0033e6, #00b4ff)', flexShrink: 0 }}
        className="w-7 h-7 rounded-lg flex items-center justify-center mt-0.5"
      >
        <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
        </svg>
      </div>
      <div
        style={{ background: 'rgba(77,120,255,0.08)', border: '1px solid rgba(77,120,255,0.15)' }}
        className="flex-1 rounded-xl px-4 py-3 text-sm text-theme-secondary leading-relaxed"
      >
        {lines.map((line, i) => {
          if (line.startsWith('## ')) return <p key={i} className="font-bold text-theme-text mt-3 mb-1 first:mt-0">{line.slice(3)}</p>;
          if (line.startsWith('# ')) return <p key={i} className="font-bold text-theme-text text-base mt-3 mb-1 first:mt-0">{line.slice(2)}</p>;
          if (line.startsWith('- ') || line.startsWith('* ')) return <p key={i} className="pl-3 before:content-['•'] before:mr-2 before:text-brand-400 dark:text-brand-400">{line.slice(2)}</p>;
          if (line.startsWith('**') && line.endsWith('**')) return <p key={i} className="font-semibold text-theme-text">{line.slice(2, -2)}</p>;
          if (line === '') return <div key={i} className="h-2" />;
          return <p key={i}>{line}</p>;
        })}
      </div>
    </div>
  );
}

function UserMessage({ content }: { content: string }) {
  return (
    <div className="flex gap-3 justify-end">
      <div
        style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.08)' }}
        className="max-w-[75%] rounded-xl px-4 py-3 text-sm text-theme-text"
      >
        {content}
      </div>
    </div>
  );
}

export function CampaignChatPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isComplete, setIsComplete] = useState(false);
  const [confirming, setConfirming] = useState(false);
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

  const handleSend = () => {
    const text = input.trim();
    if (!text || chatMutation.isPending) return;
    setInput('');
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
      <div className="flex items-center justify-center min-h-screen text-theme-secondary text-sm">
        Loading campaign…
      </div>
    );
  }

  return (
    <div className="flex flex-col h-[calc(100vh-56px)]">
      {/* Top bar */}
      <div
        style={{ borderBottom: '1px solid rgba(77,120,255,0.12)', background: 'rgba(3,11,26,0.8)' }}
        className="px-4 py-3 flex items-center gap-3"
      >
        <button
          onClick={() => navigate('/campaigns')}
          className="text-theme-secondary hover:text-theme-text transition-colors"
        >
          ←
        </button>
        <span className="text-sm font-medium text-theme-text truncate">
          {campaign?.name ?? 'Campaign'}
        </span>
        {isComplete && (
          <span className="ml-auto text-xs text-theme-success bg-theme-success-bg px-2 py-0.5 rounded-full">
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
              style={{ background: 'linear-gradient(135deg, #0033e6, #00b4ff)', flexShrink: 0 }}
              className="w-7 h-7 rounded-lg flex items-center justify-center mt-0.5"
            >
              <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
              </svg>
            </div>
            <div
              style={{ background: 'rgba(77,120,255,0.08)', border: '1px solid rgba(77,120,255,0.15)' }}
              className="rounded-xl px-4 py-3 text-sm text-theme-secondary"
            >
              <span className="animate-pulse">Thinking…</span>
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Confirm banner */}
      {isComplete && (
        <div
          style={{ borderTop: '1px solid rgba(0,200,117,0.2)', background: 'rgba(0,200,117,0.06)' }}
          className="px-4 py-3 flex items-center justify-between max-w-3xl w-full mx-auto"
        >
          <p className="text-sm text-theme-success">
            Campaign context complete — confirm to lock it in.
          </p>
          <button
            onClick={() => { setConfirming(true); confirmMutation.mutate(); }}
            disabled={confirming}
            style={{ background: 'linear-gradient(135deg, #00a060, #00c875)' }}
            className="px-4 py-1.5 rounded-lg text-sm font-semibold text-white disabled:opacity-60"
          >
            {confirming ? 'Confirming…' : 'Confirm campaign'}
          </button>
        </div>
      )}

      {/* Input */}
      {!isComplete && (
        <div
          style={{ borderTop: '1px solid rgba(77,120,255,0.12)', background: 'rgba(3,11,26,0.9)' }}
          className="px-4 py-3"
        >
          <div className="max-w-3xl mx-auto flex gap-3 items-end">
            <textarea
              ref={textareaRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Type your answer… (Enter to send, Shift+Enter for new line)"
              rows={2}
              style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(77,120,255,0.2)' }}
              className="flex-1 rounded-xl px-4 py-3 text-sm text-theme-text placeholder-[#4a6080] resize-none outline-none focus:border-[rgba(77,120,255,0.5)] transition-colors"
            />
            <button
              onClick={handleSend}
              disabled={!input.trim() || chatMutation.isPending}
              style={{ background: 'linear-gradient(135deg, #0033e6, #00b4ff)' }}
              className="px-4 py-3 rounded-xl text-white disabled:opacity-40 transition-opacity flex-shrink-0"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
              </svg>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
