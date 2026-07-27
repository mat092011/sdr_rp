import { useEffect, useRef, useState, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { teleprompterApi } from '../../api/gateway';
import type { Cue, CueKind, TeleprompterSession, TranscriptSpeaker } from '../../api/gateway';
import { Card, Spinner, FormError } from '../../components/ui';

// How long each mic chunk is before it's flushed to transcription. Short enough
// to feel live, long enough to be a decodable webm blob.
const CHUNK_MS = 5000;

const CUE_STYLES: Record<CueKind, string> = {
  objection: 'border-l-2 border-orange text-content-primary',
  answer: 'border-l-2 border-brand-400 text-content-primary',
  question: 'border-l-2 border-info text-content-primary',
  proof: 'border-l-2 border-ok text-content-primary',
  warning: 'border-l-2 border-bad text-content-primary',
};

const btnPrimary = 'px-4 py-2 rounded-lg text-sm font-medium bg-brand-600 text-white hover:bg-brand-500 disabled:opacity-40';
const btnGhost = 'px-4 py-2 rounded-lg text-sm font-medium bg-surface-input text-content-secondary hover:text-content-primary border border-brand/15 disabled:opacity-40';

export function TeleprompterPage() {
  const { t } = useTranslation('teleprompter');
  const [params] = useSearchParams();

  const [session, setSession] = useState<TeleprompterSession | null>(null);
  const [recording, setRecording] = useState(false);
  const [speaker, setSpeaker] = useState<TranscriptSpeaker>('prospect');
  const [manual, setManual] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const activeRef = useRef(false);
  const speakerRef = useRef<TranscriptSpeaker>('prospect');
  const sessionIdRef = useRef<string | null>(null);
  speakerRef.current = speaker;

  const merge = useCallback((s: TeleprompterSession) => setSession(s), []);

  const sendChunk = useCallback(async (blob: Blob) => {
    const id = sessionIdRef.current;
    if (!id || blob.size < 2000) return; // skip tiny/near-silent blobs
    try {
      const res = await teleprompterApi.audio(id, blob, speakerRef.current);
      merge(res.session);
    } catch {
      /* a dropped chunk must not break the call; keep going */
    }
  }, [merge]);

  const startRecorder = useCallback((stream: MediaStream) => {
    const chunks: Blob[] = [];
    const rec = new MediaRecorder(stream, MediaRecorder.isTypeSupported('audio/webm') ? { mimeType: 'audio/webm' } : undefined);
    rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    rec.onstop = () => {
      const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
      void sendChunk(blob);
      if (activeRef.current && streamRef.current) startRecorder(streamRef.current); // next chunk
    };
    recorderRef.current = rec;
    rec.start();
  }, [sendChunk]);

  const start = useCallback(async () => {
    setError(null);
    setBusy(true);
    try {
      let s = session;
      if (!s) {
        s = await teleprompterApi.start({
          agentId: params.get('agentId') ?? undefined,
          leadId: params.get('leadId') ?? undefined,
          researchRunId: params.get('researchRunId') ?? undefined,
          source: 'browser',
        });
        setSession(s);
        sessionIdRef.current = s.id;
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      activeRef.current = true;
      setRecording(true);
      startRecorder(stream);
      // Flush a chunk every CHUNK_MS by stopping (onstop sends + restarts).
      intervalRef.current = setInterval(() => {
        if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
      }, CHUNK_MS);
    } catch (e) {
      setError((e as Error).message || t('errors.mic'));
    } finally {
      setBusy(false);
    }
  }, [session, params, startRecorder, t]);

  const stop = useCallback(() => {
    activeRef.current = false;
    setRecording(false);
    if (intervalRef.current) clearInterval(intervalRef.current);
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
    streamRef.current?.getTracks().forEach((tr) => tr.stop());
    streamRef.current = null;
  }, []);

  const endCall = useCallback(async () => {
    stop();
    const id = sessionIdRef.current;
    if (id) { try { await teleprompterApi.end(id); } catch { /* ignore */ } }
  }, [stop]);

  const sendManual = useCallback(async () => {
    const id = sessionIdRef.current;
    const text = manual.trim();
    if (!id || !text) return;
    setManual('');
    try {
      const res = await teleprompterApi.segment(id, 'prospect', text);
      merge(res.session);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [manual, merge]);

  // Cleanup on unmount.
  useEffect(() => () => stop(), [stop]);

  const transcript = session?.transcript ?? [];
  const cues = session?.cues ?? [];

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
        <div>
          <h1 className="text-2xl font-bold text-content-primary">{t('title')}</h1>
          <p className="text-sm text-content-muted mt-1">{t('subtitle')}</p>
        </div>
        <div className="flex items-center gap-2">
          {!recording ? (
            <button className={btnPrimary} disabled={busy} onClick={start}>
              {busy ? <Spinner size="sm" /> : t('controls.start')}
            </button>
          ) : (
            <button className={btnGhost} onClick={stop}>{t('controls.pause')}</button>
          )}
          <button className={btnGhost} disabled={!session} onClick={endCall}>{t('controls.end')}</button>
        </div>
      </div>

      <p className="text-xs text-content-faint mb-4">{t('browserNote')}</p>
      {error && <FormError message={error} />}

      <div className="grid md:grid-cols-2 gap-4">
        {/* Live transcript */}
        <Card className="p-4 flex flex-col h-[60vh]">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-semibold text-content-primary">{t('transcript.title')}</h2>
            {recording && (
              <span className="inline-flex items-center gap-1.5 text-xs text-bad-text">
                <span className="w-2 h-2 rounded-full bg-bad animate-pulse" /> {t('transcript.live')}
              </span>
            )}
          </div>
          {/* Speaker toggle — who is talking right now (browser single-mic limitation) */}
          <div className="flex gap-1.5 mb-3">
            {(['rep', 'prospect'] as TranscriptSpeaker[]).map((sp) => (
              <button
                key={sp}
                onClick={() => setSpeaker(sp)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium border ${speaker === sp ? 'bg-brand-600 text-white border-brand-600' : 'bg-surface-input text-content-secondary border-brand/15'}`}
              >
                {t(`speaker.${sp}`)}
              </button>
            ))}
          </div>
          <div className="flex-1 overflow-y-auto space-y-2">
            {transcript.length === 0 && <p className="text-xs text-content-muted">{t('transcript.empty')}</p>}
            {transcript.map((seg, i) => (
              <div key={i} className={`text-sm ${seg.speaker === 'rep' ? 'text-content-muted' : 'text-content-primary'}`}>
                <span className="text-xs uppercase tracking-wide mr-2 text-content-faint">{t(`speaker.${seg.speaker}`)}</span>
                {seg.text}
              </div>
            ))}
          </div>
          {/* Manual prospect line — fallback when audio capture of the prospect isn't available */}
          <div className="flex gap-2 mt-3">
            <input
              className="flex-1 rounded-lg bg-surface-input border border-brand/15 px-3 py-2 text-sm text-content-primary"
              placeholder={t('transcript.manualPlaceholder')}
              value={manual}
              onChange={(e) => setManual(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void sendManual(); } }}
            />
            <button className={btnGhost} disabled={!session || !manual.trim()} onClick={sendManual}>{t('transcript.send')}</button>
          </div>
        </Card>

        {/* Live cues */}
        <Card className="p-4 h-[60vh] overflow-y-auto">
          <h2 className="font-semibold text-content-primary mb-3">{t('cues.title')}</h2>
          {cues.length === 0 ? (
            <p className="text-xs text-content-muted">{t('cues.empty')}</p>
          ) : (
            <div className="space-y-2">
              {[...cues].reverse().map((c: Cue, i) => (
                <div key={i} className={`pl-3 py-1.5 rounded-r-md bg-surface-input/60 ${CUE_STYLES[c.kind]}`}>
                  <span className="text-[10px] uppercase tracking-widest text-content-faint block">{t(`cues.kind.${c.kind}`)}</span>
                  <span className="text-sm">{c.text}</span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
