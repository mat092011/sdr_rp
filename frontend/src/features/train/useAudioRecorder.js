import { useState, useRef, useCallback } from 'react';
export function useAudioRecorder() {
    const [isRecording, setIsRecording] = useState(false);
    const [audioBlob, setAudioBlob] = useState(null);
    const [error, setError] = useState(null);
    const mediaRecorderRef = useRef(null);
    const chunksRef = useRef([]);
    const streamRef = useRef(null);
    const startRecording = useCallback(async () => {
        setError(null);
        setAudioBlob(null);
        chunksRef.current = [];
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            streamRef.current = stream;
            // Prefer webm/opus, fall back to whatever the browser supports
            const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
                ? 'audio/webm;codecs=opus'
                : MediaRecorder.isTypeSupported('audio/webm')
                    ? 'audio/webm'
                    : '';
            const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
            mediaRecorderRef.current = recorder;
            recorder.ondataavailable = (e) => {
                if (e.data.size > 0) {
                    chunksRef.current.push(e.data);
                }
            };
            recorder.onstop = () => {
                const blob = new Blob(chunksRef.current, {
                    type: mimeType || 'audio/webm',
                });
                setAudioBlob(blob);
                // Release microphone
                stream.getTracks().forEach((track) => track.stop());
                streamRef.current = null;
            };
            recorder.start(100); // collect chunks every 100ms
            setIsRecording(true);
        }
        catch (err) {
            if (err instanceof DOMException) {
                if (err.name === 'NotAllowedError') {
                    setError('Microphone access denied. Please allow microphone access and try again.');
                }
                else if (err.name === 'NotFoundError') {
                    setError('No microphone found. Please connect a microphone and try again.');
                }
                else {
                    setError(`Could not start recording: ${err.message}`);
                }
            }
            else {
                setError('An unexpected error occurred while accessing the microphone.');
            }
        }
    }, []);
    const stopRecording = useCallback(() => {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
            mediaRecorderRef.current.stop();
            setIsRecording(false);
        }
    }, []);
    return {
        isRecording,
        audioBlob,
        error,
        startRecording,
        stopRecording,
    };
}
