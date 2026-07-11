import { useState, useRef, useCallback } from 'react';
import { trimSilence } from './audioUtils';
const SILENCE_RMS_THRESHOLD = 0.015;
const SILENCE_CHECK_INTERVAL_MS = 100;
const MIN_RECORDING_BEFORE_SILENCE_MS = 500;
export function useAudioRecorder(options = {}) {
    const { silenceTimeoutMs = 2000, lang = 'en-US' } = options;
    const [isRecording, setIsRecording] = useState(false);
    const [isProcessingAudio, setIsProcessingAudio] = useState(false);
    const [audioBlob, setAudioBlob] = useState(null);
    const [transcriptionResult, setTranscriptionResult] = useState(null);
    const [interimTranscript, setInterimTranscript] = useState('');
    const [error, setError] = useState(null);
    const mediaRecorderRef = useRef(null);
    const chunksRef = useRef([]);
    const streamRef = useRef(null);
    const silenceCtxRef = useRef(null);
    const analyserRef = useRef(null);
    const silenceIntervalRef = useRef(null);
    const lastSpeechAtRef = useRef(0);
    const recordingStartedAtRef = useRef(0);
    const speechRecRef = useRef(null);
    const speechTranscriptRef = useRef('');
    const cleanupSilenceDetection = useCallback(() => {
        if (silenceIntervalRef.current !== null) {
            clearInterval(silenceIntervalRef.current);
            silenceIntervalRef.current = null;
        }
        analyserRef.current = null;
        silenceCtxRef.current?.close().catch(() => { });
        silenceCtxRef.current = null;
    }, []);
    const stopSpeechRecognition = useCallback(() => {
        if (speechRecRef.current) {
            speechRecRef.current.onresult = null;
            speechRecRef.current.onerror = null;
            speechRecRef.current.onend = null;
            try {
                speechRecRef.current.stop();
            }
            catch { /* ignore */ }
            speechRecRef.current = null;
        }
    }, []);
    const stopRecording = useCallback(() => {
        cleanupSilenceDetection();
        stopSpeechRecognition();
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
            mediaRecorderRef.current.stop();
            setIsRecording(false);
        }
    }, [cleanupSilenceDetection, stopSpeechRecognition]);
    const startRecording = useCallback(async () => {
        setError(null);
        setAudioBlob(null);
        setTranscriptionResult(null);
        setInterimTranscript('');
        speechTranscriptRef.current = '';
        chunksRef.current = [];
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            streamRef.current = stream;
            const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
                ? 'audio/webm;codecs=opus'
                : MediaRecorder.isTypeSupported('audio/webm')
                    ? 'audio/webm'
                    : '';
            const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
            mediaRecorderRef.current = recorder;
            recorder.ondataavailable = (e) => {
                if (e.data.size > 0)
                    chunksRef.current.push(e.data);
            };
            recorder.onstop = () => {
                const rawBlob = new Blob(chunksRef.current, { type: mimeType || 'audio/webm' });
                stream.getTracks().forEach((track) => track.stop());
                streamRef.current = null;
                const capturedTranscript = speechTranscriptRef.current.trim() || null;
                setInterimTranscript('');
                setTranscriptionResult(capturedTranscript);
                setIsProcessingAudio(true);
                const timeout = new Promise((resolve) => setTimeout(() => resolve(rawBlob), 3000));
                void Promise.race([trimSilence(rawBlob).catch(() => rawBlob), timeout]).then((blob) => {
                    setIsProcessingAudio(false);
                    setAudioBlob(blob);
                });
            };
            recorder.start(100);
            setIsRecording(true);
            // Web Speech API — client-side transcription (Whisper fallback if unsupported/empty)
            const win = window;
            const SpeechRecognitionClass = win.SpeechRecognition ?? win.webkitSpeechRecognition;
            if (SpeechRecognitionClass) {
                const rec = new SpeechRecognitionClass();
                rec.lang = lang;
                rec.continuous = true;
                rec.interimResults = true;
                rec.onresult = (event) => {
                    let interim = '';
                    for (let i = event.resultIndex; i < event.results.length; i++) {
                        const result = event.results[i];
                        if (!result)
                            continue;
                        if (result.isFinal) {
                            speechTranscriptRef.current += (speechTranscriptRef.current ? ' ' : '') +
                                (result[0]?.transcript ?? '');
                        }
                        else {
                            interim += result[0]?.transcript ?? '';
                        }
                    }
                    setInterimTranscript((speechTranscriptRef.current ? speechTranscriptRef.current + ' ' : '') + interim);
                };
                rec.onerror = () => { };
                rec.onend = () => {
                    // Restart if still recording (browser stops recognition on silence)
                    if (mediaRecorderRef.current?.state === 'recording') {
                        try {
                            rec.start();
                        }
                        catch { /* ignore */ }
                    }
                };
                try {
                    rec.start();
                }
                catch { /* ignore */ }
                speechRecRef.current = rec;
            }
            // Silence detection via AnalyserNode
            const silenceCtx = new AudioContext();
            silenceCtxRef.current = silenceCtx;
            const source = silenceCtx.createMediaStreamSource(stream);
            const analyser = silenceCtx.createAnalyser();
            analyser.fftSize = 256;
            source.connect(analyser);
            analyserRef.current = analyser;
            const data = new Float32Array(analyser.fftSize);
            recordingStartedAtRef.current = Date.now();
            lastSpeechAtRef.current = Date.now();
            silenceIntervalRef.current = setInterval(() => {
                const an = analyserRef.current;
                if (!an)
                    return;
                an.getFloatTimeDomainData(data);
                let sum = 0;
                for (let i = 0; i < data.length; i++)
                    sum += data[i] * data[i];
                const rms = Math.sqrt(sum / data.length);
                if (rms > SILENCE_RMS_THRESHOLD) {
                    lastSpeechAtRef.current = Date.now();
                }
                const elapsed = Date.now() - recordingStartedAtRef.current;
                const silenceDuration = Date.now() - lastSpeechAtRef.current;
                if (elapsed > MIN_RECORDING_BEFORE_SILENCE_MS && silenceDuration >= silenceTimeoutMs) {
                    stopRecording();
                }
            }, SILENCE_CHECK_INTERVAL_MS);
        }
        catch (err) {
            if (err instanceof DOMException) {
                if (err.name === 'NotAllowedError') {
                    setError('MIC_DENIED');
                }
                else if (err.name === 'NotFoundError') {
                    setError('NO_MIC');
                }
                else {
                    setError(`MIC_START:${err.message}`);
                }
            }
            else {
                setError('MIC_UNEXPECTED');
            }
        }
    }, [silenceTimeoutMs, lang, stopRecording]);
    return { isRecording, isProcessingAudio, audioBlob, transcriptionResult, interimTranscript, error, startRecording, stopRecording };
}
