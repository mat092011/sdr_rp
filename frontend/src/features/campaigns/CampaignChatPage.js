import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { campaignApi } from '../../api/gateway';
import { AssistantMessage } from './components/AssistantMessage';
import { UserMessage } from './components/UserMessage';
export function CampaignChatPage() {
    const { id } = useParams();
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const { t } = useTranslation();
    const [input, setInput] = useState('');
    const [messages, setMessages] = useState([]);
    const [isComplete, setIsComplete] = useState(false);
    const [confirming, setConfirming] = useState(false);
    const bottomRef = useRef(null);
    const textareaRef = useRef(null);
    const { data: campaign, isLoading } = useQuery({
        queryKey: ['campaign', id],
        queryFn: () => campaignApi.get(id),
        enabled: !!id,
    });
    // Hydrate messages from stored chat history
    useEffect(() => {
        if (campaign) {
            setMessages(campaign.chatHistory);
            if (campaign.summary)
                setIsComplete(true);
            // Greet on first load with no history
            if (campaign.chatHistory.length === 0) {
                setMessages([
                    {
                        role: 'assistant',
                        content: t('campaigns.chat.greeting', { goal: campaign.goal }),
                    },
                ]);
            }
        }
    }, [campaign?.id]);
    useEffect(() => {
        bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages]);
    const chatMutation = useMutation({
        mutationFn: (message) => campaignApi.chat({ campaignId: id, message }),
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
        mutationFn: () => campaignApi.update(id, {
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
        if (!text || chatMutation.isPending)
            return;
        setInput('');
        setMessages((prev) => [...prev, { role: 'user', content: text }]);
        chatMutation.mutate(text);
    };
    const handleKeyDown = (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            handleSend();
        }
    };
    if (isLoading) {
        return (_jsx("div", { className: "flex items-center justify-center min-h-screen text-[#85a8ff] text-sm", children: t('campaigns.chat.loading') }));
    }
    return (_jsxs("div", { className: "flex flex-col h-[calc(100vh-56px)]", children: [_jsxs("div", { style: { borderBottom: '1px solid rgba(77,120,255,0.12)', background: 'rgba(3,11,26,0.8)' }, className: "px-4 py-3 flex items-center gap-3", children: [_jsx("button", { onClick: () => navigate('/campaigns'), className: "text-[#85a8ff] hover:text-[#f0f4ff] transition-colors", children: "\u2190" }), _jsx("span", { className: "text-sm font-medium text-[#f0f4ff] truncate", children: campaign?.name ?? t('campaigns.chat.campaign') }), isComplete && (_jsx("span", { className: "ml-auto text-xs text-[#00c875] bg-[rgba(0,200,117,0.12)] px-2 py-0.5 rounded-full", children: t('campaigns.chat.readyToConfirm') }))] }), _jsxs("div", { className: "flex-1 overflow-y-auto px-4 py-6 space-y-5 max-w-3xl w-full mx-auto", children: [messages.map((m, i) => m.role === 'assistant' ? (_jsx(AssistantMessage, { content: m.content }, i)) : (_jsx(UserMessage, { content: m.content }, i))), chatMutation.isPending && (_jsxs("div", { className: "flex gap-3", children: [_jsx("div", { style: { background: 'linear-gradient(135deg, #0033e6, #00b4ff)', flexShrink: 0 }, className: "w-7 h-7 rounded-lg flex items-center justify-center mt-0.5", children: _jsx("svg", { className: "w-4 h-4 text-white", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: _jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M13 10V3L4 14h7v7l9-11h-7z" }) }) }), _jsx("div", { style: { background: 'rgba(77,120,255,0.08)', border: '1px solid rgba(77,120,255,0.15)' }, className: "rounded-xl px-4 py-3 text-sm text-[#85a8ff]", children: _jsx("span", { className: "animate-pulse", children: t('campaigns.chat.thinking') }) })] })), _jsx("div", { ref: bottomRef })] }), isComplete && (_jsxs("div", { style: { borderTop: '1px solid rgba(0,200,117,0.2)', background: 'rgba(0,200,117,0.06)' }, className: "px-4 py-3 flex items-center justify-between max-w-3xl w-full mx-auto", children: [_jsx("p", { className: "text-sm text-[#00c875]", children: t('campaigns.chat.complete') }), _jsx("button", { onClick: () => { setConfirming(true); confirmMutation.mutate(); }, disabled: confirming, style: { background: 'linear-gradient(135deg, #00a060, #00c875)' }, className: "px-4 py-1.5 rounded-lg text-sm font-semibold text-white disabled:opacity-60", children: confirming ? t('campaigns.chat.confirming') : t('campaigns.chat.confirm') })] })), !isComplete && (_jsx("div", { style: { borderTop: '1px solid rgba(77,120,255,0.12)', background: 'rgba(3,11,26,0.9)' }, className: "px-4 py-3", children: _jsxs("div", { className: "max-w-3xl mx-auto flex gap-3 items-end", children: [_jsx("textarea", { ref: textareaRef, value: input, onChange: (e) => setInput(e.target.value), onKeyDown: handleKeyDown, placeholder: t('campaigns.chat.inputPlaceholder'), rows: 2, style: { background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(77,120,255,0.2)' }, className: "flex-1 rounded-xl px-4 py-3 text-sm text-[#f0f4ff] placeholder-[#4a6080] resize-none outline-none focus:border-[rgba(77,120,255,0.5)] transition-colors" }), _jsx("button", { onClick: handleSend, disabled: !input.trim() || chatMutation.isPending, "aria-label": t('campaigns.chat.sendMessage'), title: t('campaigns.chat.sendMessage'), style: { background: 'linear-gradient(135deg, #0033e6, #00b4ff)' }, className: "px-4 py-3 rounded-xl text-white disabled:opacity-40 transition-opacity flex-shrink-0", children: _jsx("svg", { "aria-hidden": "true", className: "w-4 h-4", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: _jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M12 19l9 2-9-18-9 18 9-2zm0 0v-8" }) }) })] }) }))] }));
}
