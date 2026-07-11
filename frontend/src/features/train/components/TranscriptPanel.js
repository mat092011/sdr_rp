import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
export function TranscriptPanel({ transcript, streamingContent, interimTranscript, }) {
    const bottomRef = useRef(null);
    const { t } = useTranslation();
    useEffect(() => {
        bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [transcript.length, streamingContent, interimTranscript]);
    if (transcript.length === 0) {
        return (_jsx("div", { className: "flex-1 flex items-center justify-center text-sm text-[#4d78ff] py-8", children: t('train.connecting') }));
    }
    return (_jsxs("div", { className: "flex-1 overflow-y-auto space-y-3 p-4", children: [transcript.map((turn, i) => (_jsx("div", { className: `flex gap-2 ${turn.role === 'rep' ? 'flex-row-reverse' : 'flex-row'}`, children: _jsx("div", { className: "max-w-[80%] px-3 py-2 rounded-xl text-sm leading-relaxed", style: turn.role === 'rep'
                        ? {
                            background: 'linear-gradient(135deg, #0033e6, #00b4ff)',
                            color: '#fff',
                            borderTopRightRadius: 4,
                        }
                        : {
                            background: 'rgba(77, 120, 255, 0.12)',
                            border: '1px solid rgba(77, 120, 255, 0.2)',
                            color: '#b9cdff',
                            borderTopLeftRadius: 4,
                        }, children: turn.content }) }, i))), streamingContent && (_jsx("div", { className: "flex gap-2 flex-row", children: _jsxs("div", { className: "max-w-[80%] px-3 py-2 rounded-xl text-sm leading-relaxed", style: {
                        background: 'rgba(77, 120, 255, 0.12)',
                        border: '1px solid rgba(77, 120, 255, 0.2)',
                        color: '#b9cdff',
                        borderTopLeftRadius: 4,
                    }, children: [streamingContent, _jsx("span", { className: "inline-block w-0.5 h-3.5 bg-[#85a8ff] ml-0.5 animate-pulse align-middle" })] }) })), interimTranscript && (_jsx("div", { className: "flex gap-2 flex-row-reverse", children: _jsxs("div", { className: "max-w-[80%] px-3 py-2 rounded-xl text-sm leading-relaxed opacity-70", style: {
                        background: 'linear-gradient(135deg, #0033e6, #00b4ff)',
                        color: '#fff',
                        borderTopRightRadius: 4,
                    }, children: [interimTranscript, _jsx("span", { className: "inline-block w-0.5 h-3.5 bg-white/70 ml-0.5 animate-pulse align-middle" })] }) })), _jsx("div", { ref: bottomRef })] }));
}
