import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { campaignApi } from '../../api/gateway';
function AssistantMessage({ content }) {
    // Render simple markdown-like formatting for the final summary
    const lines = content.split('\n');
    return (_jsxs("div", { className: "flex gap-3", children: [_jsx("div", { style: { background: 'linear-gradient(135deg, #0033e6, #00b4ff)', flexShrink: 0 }, className: "w-7 h-7 rounded-lg flex items-center justify-center mt-0.5", children: _jsx("svg", { className: "w-4 h-4 text-white", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: _jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M13 10V3L4 14h7v7l9-11h-7z" }) }) }), _jsx("div", { style: { background: 'rgba(77,120,255,0.08)', border: '1px solid rgba(77,120,255,0.15)' }, className: "flex-1 rounded-xl px-4 py-3 text-sm text-theme-secondary leading-relaxed", children: lines.map((line, i) => {
                    if (line.startsWith('## '))
                        return _jsx("p", { className: "font-bold text-theme-text mt-3 mb-1 first:mt-0", children: line.slice(3) }, i);
                    if (line.startsWith('# '))
                        return _jsx("p", { className: "font-bold text-theme-text text-base mt-3 mb-1 first:mt-0", children: line.slice(2) }, i);
                    if (line.startsWith('- ') || line.startsWith('* '))
                        return _jsx("p", { className: "pl-3 before:content-['\u2022'] before:mr-2 before:text-brand-400 dark:text-brand-400", children: line.slice(2) }, i);
                    if (line.startsWith('**') && line.endsWith('**'))
                        return _jsx("p", { className: "font-semibold text-theme-text", children: line.slice(2, -2) }, i);
                    if (line === '')
                        return _jsx("div", { className: "h-2" }, i);
                    return _jsx("p", { children: line }, i);
                }) })] }));
}
function UserMessage({ content }) {
    return (_jsx("div", { className: "flex gap-3 justify-end", children: _jsx("div", { style: { background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.08)' }, className: "max-w-[75%] rounded-xl px-4 py-3 text-sm text-theme-text", children: content }) }));
}
export function CampaignChatPage() {
    const { id } = useParams();
    const navigate = useNavigate();
    const queryClient = useQueryClient();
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
        return (_jsx("div", { className: "flex items-center justify-center min-h-screen text-theme-secondary text-sm", children: "Loading campaign\u2026" }));
    }
    return (_jsxs("div", { className: "flex flex-col h-[calc(100vh-56px)]", children: [_jsxs("div", { style: { borderBottom: '1px solid rgba(77,120,255,0.12)', background: 'rgba(3,11,26,0.8)' }, className: "px-4 py-3 flex items-center gap-3", children: [_jsx("button", { onClick: () => navigate('/campaigns'), className: "text-theme-secondary hover:text-theme-text transition-colors", children: "\u2190" }), _jsx("span", { className: "text-sm font-medium text-theme-text truncate", children: campaign?.name ?? 'Campaign' }), isComplete && (_jsx("span", { className: "ml-auto text-xs text-theme-success bg-theme-success-bg px-2 py-0.5 rounded-full", children: "Ready to confirm" }))] }), _jsxs("div", { className: "flex-1 overflow-y-auto px-4 py-6 space-y-5 max-w-3xl w-full mx-auto", children: [messages.map((m, i) => m.role === 'assistant' ? (_jsx(AssistantMessage, { content: m.content }, i)) : (_jsx(UserMessage, { content: m.content }, i))), chatMutation.isPending && (_jsxs("div", { className: "flex gap-3", children: [_jsx("div", { style: { background: 'linear-gradient(135deg, #0033e6, #00b4ff)', flexShrink: 0 }, className: "w-7 h-7 rounded-lg flex items-center justify-center mt-0.5", children: _jsx("svg", { className: "w-4 h-4 text-white", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: _jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M13 10V3L4 14h7v7l9-11h-7z" }) }) }), _jsx("div", { style: { background: 'rgba(77,120,255,0.08)', border: '1px solid rgba(77,120,255,0.15)' }, className: "rounded-xl px-4 py-3 text-sm text-theme-secondary", children: _jsx("span", { className: "animate-pulse", children: "Thinking\u2026" }) })] })), _jsx("div", { ref: bottomRef })] }), isComplete && (_jsxs("div", { style: { borderTop: '1px solid rgba(0,200,117,0.2)', background: 'rgba(0,200,117,0.06)' }, className: "px-4 py-3 flex items-center justify-between max-w-3xl w-full mx-auto", children: [_jsx("p", { className: "text-sm text-theme-success", children: "Campaign context complete \u2014 confirm to lock it in." }), _jsx("button", { onClick: () => { setConfirming(true); confirmMutation.mutate(); }, disabled: confirming, style: { background: 'linear-gradient(135deg, #00a060, #00c875)' }, className: "px-4 py-1.5 rounded-lg text-sm font-semibold text-white disabled:opacity-60", children: confirming ? 'Confirming…' : 'Confirm campaign' })] })), !isComplete && (_jsx("div", { style: { borderTop: '1px solid rgba(77,120,255,0.12)', background: 'rgba(3,11,26,0.9)' }, className: "px-4 py-3", children: _jsxs("div", { className: "max-w-3xl mx-auto flex gap-3 items-end", children: [_jsx("textarea", { ref: textareaRef, value: input, onChange: (e) => setInput(e.target.value), onKeyDown: handleKeyDown, placeholder: "Type your answer\u2026 (Enter to send, Shift+Enter for new line)", rows: 2, style: { background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(77,120,255,0.2)' }, className: "flex-1 rounded-xl px-4 py-3 text-sm text-theme-text placeholder-[#4a6080] resize-none outline-none focus:border-[rgba(77,120,255,0.5)] transition-colors" }), _jsx("button", { onClick: handleSend, disabled: !input.trim() || chatMutation.isPending, style: { background: 'linear-gradient(135deg, #0033e6, #00b4ff)' }, className: "px-4 py-3 rounded-xl text-white disabled:opacity-40 transition-opacity flex-shrink-0", children: _jsx("svg", { className: "w-4 h-4", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: _jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M12 19l9 2-9-18-9 18 9-2zm0 0v-8" }) }) })] }) }))] }));
}
