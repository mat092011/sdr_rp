import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAudioRecorder } from './useAudioRecorder';
import { useCallSession } from './useCallSession';
import type { CallConfig } from './useCallSession';
import type { CallType, Difficulty, TranscriptTurn } from '../../types';
import { useTenant } from '../../contexts/TenantContext';
import { useQuery } from '@tanstack/react-query';
import { usageApi, campaignApi } from '../../api/gateway';

const CARD_STYLE = {
  background: 'var(--bg-panel)',
  border: '1px solid rgba(77, 120, 255, 0.15)',
  backdropFilter: 'blur(16px)',
  WebkitBackdropFilter: 'blur(16px)',
};

const INPUT_STYLE = {
  background: 'rgba(3, 11, 26, 0.7)',
  border: '1px solid rgba(77, 120, 255, 0.3)',
  color: 'var(--text-primary)',
};

const CALL_TYPES: { id: CallType; label: string }[] = [
  { id: 'cold_call', label: 'Cold Call' },
  { id: 'discovery', label: 'Discovery' },
  { id: 'demo', label: 'Product Demo' },
  { id: 'closing', label: 'Closing' },
  { id: 'negotiation', label: 'Negotiation' },
  { id: 'objection_handling', label: 'Objection Handling' },
];

const DIFFICULTIES: { id: Difficulty; label: string; desc: string; color: string; activeColor: string }[] = [
  { id: 1, label: 'Warm', desc: 'Open, curious, easy to engage', color: 'rgba(34,197,94,0.12)', activeColor: 'rgba(34,197,94,0.25)' },
  { id: 2, label: 'Realistic', desc: 'Skeptical, guarded, standard resistance', color: 'rgba(234,179,8,0.12)', activeColor: 'rgba(234,179,8,0.25)' },
  { id: 3, label: 'Brutal', desc: 'Hostile, dismissive, looking for an exit', color: 'rgba(239,68,68,0.12)', activeColor: 'rgba(239,68,68,0.25)' },
];

const DIFFICULTY_BORDER: Record<Difficulty, { active: string; inactive: string; text: string }> = {
  1: { active: '2px solid rgba(34,197,94,0.6)', inactive: '2px solid rgba(34,197,94,0.2)', text: '#4ade80' },
  2: { active: '2px solid rgba(234,179,8,0.6)', inactive: '2px solid rgba(234,179,8,0.2)', text: '#fbbf24' },
  3: { active: '2px solid rgba(239,68,68,0.6)', inactive: '2px solid rgba(239,68,68,0.2)', text: '#f87171' },
};

// --- Setup Screen ---
interface SetupScreenProps {
  onStart: (config: CallConfig) => void;
  initialPersona?: { name: string; title: string; company: string };
  campaignName?: string;
  campaignContext?: CallConfig['campaignContext'];
}

function SetupScreen({ onStart, initialPersona, campaignName, campaignContext }: SetupScreenProps) {
  const [callType, setCallType] = useState<CallType>('cold_call');
  const [difficulty, setDifficulty] = useState<Difficulty>(2);
  const [language, setLanguage] = useState('en');
  const [personaName, setPersonaName] = useState(initialPersona?.name ?? '');
  const [personaTitle, setPersonaTitle] = useState(initialPersona?.title ?? '');
  const [personaCompany, setPersonaCompany] = useState(initialPersona?.company ?? '');

  const handleStart = () => {
    onStart({
      callType,
      persona: {
        name: personaName || 'Alex Morgan',
        title: personaTitle || 'VP of Sales',
        company: personaCompany || 'Prospect Corp',
      },
      language,
      difficulty,
      campaignContext,
    });
  };

  return (
    <div className="max-w-2xl mx-auto px-4 py-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-theme-text">Call Simulator</h1>
        <p className="text-sm text-theme-secondary mt-1">
          Practice your sales calls with an AI prospect and get instant coaching.
        </p>
        {campaignName && (
          <div
            style={{ background: 'rgba(0,180,100,0.08)', border: '1px solid rgba(0,180,100,0.2)' }}
            className="mt-3 inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs text-theme-success"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
            </svg>
            Practising: {campaignName}
          </div>
        )}
      </div>

      <div className="rounded-2xl p-6 space-y-6" style={CARD_STYLE}>
        {/* Call type */}
        <div>
          <label className="block text-sm font-semibold text-theme-text mb-2">Call type</label>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {CALL_TYPES.map((ct) => (
              <button
                key={ct.id}
                type="button"
                onClick={() => setCallType(ct.id)}
                className="py-2 px-3 rounded-lg text-sm font-medium transition-all"
                style={{
                  background: callType === ct.id ? 'rgba(0, 51, 230, 0.2)' : 'rgba(3, 11, 26, 0.5)',
                  border: callType === ct.id
                    ? '2px solid rgba(0, 120, 255, 0.5)'
                    : '2px solid rgba(77, 120, 255, 0.15)',
                  color: callType === ct.id ? 'var(--text-primary)' : 'var(--text-secondary)',
                }}
              >
                {ct.label}
              </button>
            ))}
          </div>
        </div>

        {/* Difficulty */}
        <div>
          <label className="block text-sm font-semibold text-theme-text mb-2">Prospect difficulty</label>
          <div className="grid grid-cols-3 gap-2">
            {DIFFICULTIES.map((d) => {
              const borders = DIFFICULTY_BORDER[d.id];
              const isActive = difficulty === d.id;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setDifficulty(d.id)}
                  className="text-left px-3 py-2.5 rounded-lg transition-all"
                  style={{
                    background: isActive ? d.activeColor : d.color,
                    border: isActive ? borders.active : borders.inactive,
                  }}
                >
                  <p className="text-sm font-semibold" style={{ color: isActive ? 'var(--text-primary)' : borders.text }}>
                    {d.label}
                  </p>
                  <p className="text-xs mt-0.5" style={{ color: isActive ? 'rgba(240,244,255,0.7)' : 'rgba(133,168,255,0.7)' }}>
                    {d.desc}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Prospect details */}
        <div>
          <label className="block text-sm font-semibold text-theme-text mb-2">
            Prospect details <span className="text-theme-secondary opacity-70 font-normal">(optional)</span>
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              placeholder="Name (e.g. Alex Morgan)"
              value={personaName}
              onChange={(e) => setPersonaName(e.target.value)}
              className="px-3 py-2 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#0033e6] placeholder-[#3a5299]"
              style={INPUT_STYLE}
            />
            <input
              type="text"
              placeholder="Title (e.g. VP of Sales)"
              value={personaTitle}
              onChange={(e) => setPersonaTitle(e.target.value)}
              className="px-3 py-2 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#0033e6] placeholder-[#3a5299]"
              style={INPUT_STYLE}
            />
            <input
              type="text"
              placeholder="Company"
              value={personaCompany}
              onChange={(e) => setPersonaCompany(e.target.value)}
              className="px-3 py-2 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#0033e6] placeholder-[#3a5299]"
              style={INPUT_STYLE}
            />
          </div>
        </div>

        {/* Language */}
        <div>
          <label className="block text-sm font-semibold text-theme-text mb-2">Language</label>
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="px-3 py-2 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#0033e6]"
            style={INPUT_STYLE}
          >
            <option value="en" style={{ background: 'var(--bg-base)' }}>English</option>
            <option value="fr" style={{ background: 'var(--bg-base)' }}>French</option>
            <option value="es" style={{ background: 'var(--bg-base)' }}>Spanish</option>
            <option value="de" style={{ background: 'var(--bg-base)' }}>German</option>
            <option value="pt" style={{ background: 'var(--bg-base)' }}>Portuguese</option>
          </select>
        </div>

        <button
          onClick={handleStart}
          className="w-full text-white font-semibold py-3 rounded-xl text-sm transition-all"
          style={{
            background: 'linear-gradient(135deg, #0033e6, #00b4ff)',
            boxShadow: '0 4px 20px rgba(0, 51, 230, 0.35)',
          }}
        >
          Start Call
        </button>
      </div>
    </div>
  );
}

// --- Transcript Panel ---
function TranscriptPanel({ transcript }: { transcript: TranscriptTurn[] }) {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [transcript.length]);

  if (transcript.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center text-sm text-brand-400 dark:text-brand-400 py-8">
        Connecting prospect...
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto space-y-3 p-4">
      {transcript.map((turn, i) => (
        <div
          key={i}
          className={`flex gap-2 ${turn.role === 'rep' ? 'flex-row-reverse' : 'flex-row'}`}
        >
          <div
            className="max-w-[80%] px-3 py-2 rounded-xl text-sm leading-relaxed"
            style={
              turn.role === 'rep'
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
                  }
            }
          >
            {turn.content}
          </div>
        </div>
      ))}
      <div ref={bottomRef} />
    </div>
  );
}

// --- Warmth Meter ---
function WarmthMeter({ score }: { score: number }) {
  const pct = Math.round((score / 10) * 100);
  const barColor = score >= 7 ? '#22c55e' : score >= 4 ? '#eab308' : '#ef4444';
  const textColor = score >= 7 ? '#4ade80' : score >= 4 ? '#fbbf24' : '#f87171';
  const label = score >= 7 ? 'Warm' : score >= 4 ? 'Neutral' : 'Cold';

  return (
    <div className="flex items-center gap-3">
      <span className="text-xs font-medium text-theme-secondary w-12 flex-shrink-0">Warmth</span>
      <div
        className="flex-1 h-2 rounded-full overflow-hidden"
        style={{ background: 'var(--bg-panel-border)' }}
      >
        <div
          className="h-full rounded-full transition-all duration-500"
          style={{ width: `${pct}%`, background: barColor }}
        />
      </div>
      <span className="text-xs font-semibold w-16 text-right" style={{ color: textColor }}>
        {score.toFixed(1)} — {label}
      </span>
    </div>
  );
}

// --- Hold to Record Button ---
function HoldToRecordButton({
  onPointerDown,
  onPointerUp,
  isRecording,
  isProcessing,
  disabled,
}: {
  onPointerDown: () => void;
  onPointerUp: () => void;
  isRecording: boolean;
  isProcessing: boolean;
  disabled: boolean;
}) {
  const btnStyle = isProcessing
    ? { background: 'rgba(77, 120, 255, 0.2)', border: '2px solid rgba(77, 120, 255, 0.3)', cursor: 'wait' }
    : isRecording
    ? { background: 'rgba(239, 68, 68, 0.9)', border: '2px solid rgba(239, 68, 68, 0.5)', boxShadow: '0 0 30px rgba(239, 68, 68, 0.4)' }
    : { background: 'linear-gradient(135deg, #0033e6, #00b4ff)', border: '2px solid rgba(0, 120, 255, 0.4)', boxShadow: '0 4px 20px rgba(0, 51, 230, 0.4)' };

  return (
    <button
      type="button"
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerLeave={onPointerUp}
      disabled={disabled}
      className={`w-20 h-20 rounded-full flex items-center justify-center text-white transition-all select-none touch-none disabled:opacity-50 disabled:cursor-not-allowed ${
        isRecording ? 'scale-110' : ''
      }`}
      style={btnStyle}
    >
      {isProcessing ? (
        <div className="w-6 h-6 border-2 border-white border-t-transparent rounded-full animate-spin" />
      ) : isRecording ? (
        <svg className="w-7 h-7" fill="currentColor" viewBox="0 0 24 24">
          <rect x="6" y="6" width="12" height="12" rx="2" />
        </svg>
      ) : (
        <svg className="w-7 h-7" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
        </svg>
      )}
    </button>
  );
}

// --- Main Train Page ---
export function TrainPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const campaignId = searchParams.get('campaignId');
  const { isDemo, tenant } = useTenant();

  const { data: campaign } = useQuery({
    queryKey: ['campaign', campaignId],
    queryFn: () => campaignApi.get(campaignId!),
    enabled: !!campaignId,
  });

  const campaignInitialPersona = campaign
    ? {
        name: 'Alex Morgan',
        title: campaign.context.icp.titles[0] ?? 'VP of Sales',
        company: `${campaign.context.icp.industries[0] ?? 'Prospect'} Co.`,
      }
    : undefined;

  const campaignContext = campaign
    ? {
        productName: campaign.context.productName,
        productDescription: campaign.context.productDescription,
        painPoints: campaign.context.painPoints,
        icp: campaign.context.icp,
      }
    : undefined;
  const { session, error: sessionError, initiateCall, submitTurn, endCall, reset } = useCallSession();
  const { isRecording, audioBlob, error: recorderError, startRecording, stopRecording } = useAudioRecorder();
  const [isProcessing, setIsProcessing] = useState(false);
  const audioRef = useRef<HTMLAudioElement>(null);
  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isHoldModeRef = useRef(false);

  const { data: usageSummary } = useQuery({
    queryKey: ['usage-summary'],
    queryFn: () => usageApi.getSummary(),
    enabled: isDemo,
  });

  const callsUsedToday = (usageSummary?.today as { callsCompleted?: number } | null)?.callsCompleted ?? 0;
  const demoCallLimit = tenant?.demoLimits?.callsPerDay ?? 2;

  useEffect(() => {
    if (audioBlob && session.state === 'active') {
      void handleSubmitTurn(audioBlob);
    }
  }, [audioBlob]);

  const handleSubmitTurn = async (blob: Blob) => {
    setIsProcessing(true);
    try {
      const result = await submitTurn(blob);
      const url = URL.createObjectURL(result.audioBlob);
      if (audioRef.current) {
        audioRef.current.src = url;
        void audioRef.current.play();
        audioRef.current.onended = () => URL.revokeObjectURL(url);
      }
    } catch {
      // error shown via sessionError
    } finally {
      setIsProcessing(false);
    }
  };

  const handleEndCall = () => {
    endCall();
  };

  const handleGoToReport = () => {
    navigate('/report', {
      state: {
        session: {
          callType: session.callType,
          transcript: session.transcript,
          warmthFinal: session.warmthScore,
          startedAt: session.startedAt,
        },
      },
    });
  };

  if (session.state === 'idle' || session.state === 'setup') {
    return (
      <>
        {isDemo && (
          <div className="max-w-2xl mx-auto px-4 pt-4">
            <div
              className={`text-sm px-3 py-2 rounded-lg ${
                callsUsedToday >= demoCallLimit ? 'text-red-300' : 'text-amber-300'
              }`}
              style={{
                background: callsUsedToday >= demoCallLimit
                  ? 'rgba(220, 38, 38, 0.15)'
                  : 'rgba(217, 119, 6, 0.15)',
                border: callsUsedToday >= demoCallLimit
                  ? '1px solid rgba(220, 38, 38, 0.3)'
                  : '1px solid rgba(217, 119, 6, 0.3)',
              }}
            >
              {callsUsedToday}/{demoCallLimit} calls used today (demo limit)
            </div>
          </div>
        )}
        <SetupScreen
          initialPersona={campaignInitialPersona}
          campaignName={campaign?.name}
          campaignContext={campaignContext}
          onStart={async (config) => {
          setIsProcessing(true);
          try {
            const result = await initiateCall(config);
            const url = URL.createObjectURL(result.audioBlob);
            if (audioRef.current) {
              audioRef.current.src = url;
              void audioRef.current.play();
              audioRef.current.onended = () => URL.revokeObjectURL(url);
            }
          } catch {
            // error shown via sessionError
          } finally {
            setIsProcessing(false);
          }
        }} />
      </>
    );
  }

  if (session.state === 'completed') {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center">
        <div
          className="w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4"
          style={{ background: 'rgba(34, 197, 94, 0.15)', border: '1px solid rgba(34, 197, 94, 0.3)' }}
        >
          <svg className="w-8 h-8 text-green-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
          </svg>
        </div>
        <h2 className="text-xl font-bold text-theme-text mb-2">Call ended</h2>
        <p className="text-sm text-theme-secondary mb-6">
          {session.transcript.length} turns completed. Final warmth: {session.warmthScore.toFixed(1)}/10
        </p>
        <div className="flex gap-3 justify-center">
          <button
            onClick={reset}
            className="px-4 py-2 text-sm font-medium text-theme-secondary rounded-lg transition-all"
            style={{ background: 'rgba(77, 120, 255, 0.1)', border: '1px solid rgba(77, 120, 255, 0.2)' }}
          >
            New Call
          </button>
          <button
            onClick={handleGoToReport}
            className="px-4 py-2 text-sm font-medium text-white rounded-lg transition-all"
            style={{
              background: 'linear-gradient(135deg, #0033e6, #00b4ff)',
              boxShadow: '0 4px 16px rgba(0, 51, 230, 0.3)',
            }}
          >
            View Coaching Report
          </button>
        </div>
      </div>
    );
  }

  // Active / processing call
  const isProcessingState = session.state === 'processing' || isProcessing;

  return (
    <div className="max-w-3xl mx-auto px-4 py-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-sm font-semibold text-theme-text">
            {session.persona?.name} — {session.persona?.title}, {session.persona?.company}
          </h2>
          <p className="text-xs text-theme-secondary capitalize">{session.callType?.replace(/_/g, ' ')}</p>
        </div>
        <button
          onClick={handleEndCall}
          className="px-3 py-1.5 text-xs font-medium text-red-400 rounded-lg transition-colors hover:text-red-300"
          style={{ border: '1px solid rgba(239, 68, 68, 0.3)', background: 'rgba(239, 68, 68, 0.08)' }}
        >
          End Call
        </button>
      </div>

      {/* Warmth meter */}
      <div className="mb-4">
        <WarmthMeter score={session.warmthScore} />
      </div>

      {/* Error */}
      {(sessionError || recorderError) && (
        <div
          className="mb-4 rounded-lg px-3 py-2 text-sm text-red-300"
          style={{ background: 'rgba(220, 38, 38, 0.1)', border: '1px solid rgba(220, 38, 38, 0.25)' }}
        >
          {sessionError ?? recorderError}
        </div>
      )}

      {/* Transcript */}
      <div
        className="rounded-2xl flex flex-col min-h-[400px] max-h-[500px] mb-6 overflow-hidden"
        style={CARD_STYLE}
      >
        <div
          className="px-4 py-3"
          style={{ borderBottom: '1px solid rgba(77, 120, 255, 0.12)', background: 'rgba(3, 11, 26, 0.4)' }}
        >
          <span className="text-xs font-medium text-theme-secondary">Transcript</span>
        </div>
        <TranscriptPanel transcript={session.transcript} />
      </div>

      {/* Controls */}
      <div className="flex flex-col items-center gap-3">
        <HoldToRecordButton
          onPointerDown={() => {
            if (isRecording) {
              // tap-to-stop (toggle mode)
              if (holdTimerRef.current) {
                clearTimeout(holdTimerRef.current);
                holdTimerRef.current = null;
              }
              stopRecording();
              return;
            }
            isHoldModeRef.current = false;
            void startRecording();
            holdTimerRef.current = setTimeout(() => {
              isHoldModeRef.current = true;
            }, 300);
          }}
          onPointerUp={() => {
            if (holdTimerRef.current) {
              clearTimeout(holdTimerRef.current);
              holdTimerRef.current = null;
            }
            if (isHoldModeRef.current) {
              // held long enough → stop on release
              stopRecording();
            }
            // else: tap mode, keep recording until next tap
          }}
          isRecording={isRecording}
          isProcessing={isProcessingState}
          disabled={isProcessingState}
        />
        <p className="text-xs text-brand-400 dark:text-brand-400">
          {isProcessingState
            ? session.transcript.length === 0
              ? 'Prospect is answering...'
              : 'Processing your response...'
            : isRecording
            ? 'Recording... tap to stop'
            : 'Hold or tap to speak'}
        </p>
      </div>

      <audio ref={audioRef} className="hidden" />
    </div>
  );
}
