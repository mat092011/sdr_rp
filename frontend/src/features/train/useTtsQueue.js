import { useRef, useState, useCallback } from 'react';
import { aiApi } from '../../api/gateway';
const MS_MIME = 'audio/mpeg';
const canStream = typeof window !== 'undefined' &&
    'MediaSource' in window &&
    MediaSource.isTypeSupported(MS_MIME);
function pipeToMediaSource(ms, body, signal) {
    ms.addEventListener('sourceopen', () => {
        let sb;
        try {
            sb = ms.addSourceBuffer(MS_MIME);
        }
        catch {
            return;
        }
        const queue = [];
        let appending = false;
        let streamDone = false;
        const flush = () => {
            if (appending || queue.length === 0)
                return;
            appending = true;
            sb.appendBuffer(queue.shift());
        };
        sb.addEventListener('updateend', () => {
            appending = false;
            if (queue.length > 0) {
                flush();
            }
            else if (streamDone && ms.readyState === 'open') {
                ms.endOfStream();
            }
        });
        const reader = body.getReader();
        void (async () => {
            try {
                while (true) {
                    if (signal.aborted) {
                        reader.cancel();
                        break;
                    }
                    const { done, value } = await reader.read();
                    if (done) {
                        streamDone = true;
                        if (!appending && queue.length === 0 && ms.readyState === 'open') {
                            ms.endOfStream();
                        }
                        break;
                    }
                    queue.push(value);
                    flush();
                }
            }
            catch {
                // stream aborted or network error — audio element handles stall
            }
        })();
    }, { once: true });
}
export function useTtsQueue(audioRef, voice = 'nova') {
    const slots = useRef([]);
    const abortCtrls = useRef([]);
    const nextEnqueueIndex = useRef(0);
    const nextPlayIndex = useRef(0);
    const isPlayingRef = useRef(false);
    const resetRequestedRef = useRef(false);
    const [isPlaying, setIsPlaying] = useState(false);
    const tryPlayOrdered = useCallback(() => {
        if (!audioRef.current || isPlayingRef.current || resetRequestedRef.current)
            return;
        const idx = nextPlayIndex.current;
        if (idx >= nextEnqueueIndex.current)
            return;
        const slot = slots.current[idx];
        if (slot === undefined)
            return;
        nextPlayIndex.current++;
        if (!slot) {
            tryPlayOrdered();
            return;
        }
        isPlayingRef.current = true;
        setIsPlaying(true);
        // Setting src here triggers MediaSource sourceopen → piping starts
        audioRef.current.src = slot.url;
        audioRef.current.onended = () => {
            slot.cleanup();
            isPlayingRef.current = false;
            setIsPlaying(false);
            if (!resetRequestedRef.current)
                tryPlayOrdered();
        };
        void audioRef.current.play().catch(() => {
            slot.cleanup();
            isPlayingRef.current = false;
            setIsPlaying(false);
            if (!resetRequestedRef.current)
                tryPlayOrdered();
        });
    }, [audioRef]);
    const enqueue = useCallback((text) => {
        if (resetRequestedRef.current)
            return;
        const idx = nextEnqueueIndex.current++;
        slots.current[idx] = undefined;
        const ctrl = new AbortController();
        abortCtrls.current[idx] = ctrl;
        void (async () => {
            try {
                if (canStream) {
                    const res = await aiApi.ttsFetch(text, voice, ctrl.signal);
                    if (resetRequestedRef.current)
                        return;
                    if (!res.body)
                        throw new Error('no body');
                    const ms = new MediaSource();
                    const url = URL.createObjectURL(ms);
                    const cleanup = () => URL.revokeObjectURL(url);
                    // Slot ready immediately — sourceopen fires when audio.src is set in tryPlayOrdered
                    slots.current[idx] = { url, cleanup };
                    pipeToMediaSource(ms, res.body, ctrl.signal);
                    tryPlayOrdered();
                }
                else {
                    const blob = await aiApi.tts(text, voice, ctrl.signal);
                    if (resetRequestedRef.current)
                        return;
                    const url = URL.createObjectURL(blob);
                    slots.current[idx] = { url, cleanup: () => URL.revokeObjectURL(url) };
                    tryPlayOrdered();
                }
            }
            catch (err) {
                if (err instanceof DOMException && err.name === 'AbortError')
                    return;
                slots.current[idx] = null;
                tryPlayOrdered();
            }
        })();
    }, [voice, tryPlayOrdered]);
    const reset = useCallback(() => {
        resetRequestedRef.current = true;
        for (const ctrl of abortCtrls.current)
            ctrl?.abort();
        abortCtrls.current = [];
        for (const slot of slots.current) {
            if (slot)
                slot.cleanup();
        }
        slots.current = [];
        nextEnqueueIndex.current = 0;
        nextPlayIndex.current = 0;
        if (audioRef.current) {
            audioRef.current.pause();
            audioRef.current.src = '';
            audioRef.current.onended = null;
        }
        isPlayingRef.current = false;
        setIsPlaying(false);
        resetRequestedRef.current = false;
    }, [audioRef]);
    return { enqueue, reset, isPlaying };
}
