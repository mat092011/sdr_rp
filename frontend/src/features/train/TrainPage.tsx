import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAudioRecorder } from './useAudioRecorder';
import { useCallSession } from './useCallSession';
import type { CallConfig } from './useCallSession';
import type { CallType, Personality, TranscriptTurn } from '../../types';
import { useTenant } from '../../contexts/TenantContext';
import { useQuery } from '@tanstack/react-query';
import { usageApi } from '../../api/gateway';

// --- Setup Screen ---
function SetupScreen({ onStart }: { onStart: (config: CallConfig) => void }) {
  const [callType, setCallType] = useState<CallType>('cold_call');
  const [personality, setPersonality] = useState<Personality>('skeptical');
  const [language, setLanguage] = useState('en');
  const [personaName, setPersonaName] = useState('');
  const [personaTitle, setPersonaTitle] = useState('');
  const [personaCompany, setPersonaCompany] = useState('');

  const callTypes: { id: CallType; label: string }[] = [
    { id: 'cold_call', label: 'Cold Call' },
    { id: 'discovery', label: 'Discovery' },
    { id: 'demo', label: 'Product Demo' },
    { id: 'objection_handling', label: 'Objection Handling' },
    { id: 'closing', label: 'Closing' },
  ];

  const personalities: { id: Personality; label: string; desc: string }[] = [
    { id: 'skeptical', label: 'Skeptical', desc: 'Hard to convince, lots of pushback' },
    { id: 'friendly', label: 'Friendly', desc: 'Open and receptive' },
    { id: 'busy', label: 'Busy', desc: 'Short on time, wants the point fast' },
    { id: 'analytical', label: 'Analytical', desc: 'Data-driven, asks hard questions' },
    { id: 'champion', label: 'Champion', desc: 'Already interested, help them buy' },
  ];

  const handleStart = () => {
    onStart({
      callType,
      persona: {
        name: personaName || 'Alex Morgan',
        title: personaTitle || 'VP of Sales',
        company: personaCompany || 'Prospect Corp',
        personality,
      },
      language,
    });
  };

  return (
    <div className="max-w-2xl mx-auto px-4 py-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Call Simulator</h1>
        <p className="text-sm text-gray-500 mt-1">
          Practice your sales calls with an AI prospect and get instant coaching.
        </p>
      </div>

      <div className="bg-white rounded-2xl border border-gray-200 p-6 space-y-6">
        {/* Call type */}
        <div>
          <label className="block text-sm font-semibold text-gray-900 mb-2">Call type</label>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {callTypes.map((ct) => (
              <button
                key={ct.id}
                type="button"
                onClick={() => setCallType(ct.id)}
                className={`py-2 px-3 rounded-lg text-sm font-medium border-2 transition-colors ${
                  callType === ct.id
                    ? 'border-brand-600 bg-brand-50 text-brand-700'
                    : 'border-gray-200 text-gray-600 hover:border-gray-300'
                }`}
              >
                {ct.label}
              </button>
            ))}
          </div>
        </div>

        {/* Prospect persona */}
        <div>
          <label className="block text-sm font-semibold text-gray-900 mb-2">Prospect persona</label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {personalities.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPersonality(p.id)}
                className={`text-left px-3 py-2.5 rounded-lg border-2 transition-colors ${
                  personality === p.id
                    ? 'border-brand-600 bg-brand-50'
                    : 'border-gray-200 hover:border-gray-300'
                }`}
              >
                <p className={`text-sm font-medium ${personality === p.id ? 'text-brand-700' : 'text-gray-900'}`}>
                  {p.label}
                </p>
                <p className="text-xs text-gray-500">{p.desc}</p>
              </button>
            ))}
          </div>
        </div>

        {/* Prospect details */}
        <div>
          <label className="block text-sm font-semibold text-gray-900 mb-2">
            Prospect details <span className="text-gray-400 font-normal">(optional)</span>
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              placeholder="Name (e.g. Alex Morgan)"
              value={personaName}
              onChange={(e) => setPersonaName(e.target.value)}
              className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
            <input
              type="text"
              placeholder="Title (e.g. VP of Sales)"
              value={personaTitle}
              onChange={(e) => setPersonaTitle(e.target.value)}
              className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
            <input
              type="text"
              placeholder="Company"
              value={personaCompany}
              onChange={(e) => setPersonaCompany(e.target.value)}
              className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>
        </div>

        {/* Language */}
        <div>
          <label className="block text-sm font-semibold text-gray-900 mb-2">Language</label>
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
          >
            <option value="en">English</option>
            <option value="fr">French</option>
            <option value="es">Spanish</option>
            <option value="de">German</option>
            <option value="pt">Portuguese</option>
          </select>
        </div>

        <button
          onClick={handleStart}
          className="w-full bg-brand-600 hover:bg-brand-700 text-white font-semibold py-3 rounded-xl text-sm transition-colors"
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
      <div className="flex-1 flex items-center justify-center text-sm text-gray-400 py-8">
        Start speaking to begin the call...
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
            className={`max-w-[80%] px-3 py-2 rounded-xl text-sm leading-relaxed ${
              turn.role === 'rep'
                ? 'bg-brand-600 text-white rounded-tr-sm'
                : 'bg-gray-100 text-gray-800 rounded-tl-sm'
            }`}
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
  const color =
    score >= 7 ? 'bg-green-500' : score >= 4 ? 'bg-yellow-400' : 'bg-red-400';
  const label = score >= 7 ? 'Warm' : score >= 4 ? 'Neutral' : 'Cold';

  return (
    <div className="flex items-center gap-3">
      <span className="text-xs font-medium text-gray-500 w-12 flex-shrink-0">Warmth</span>
      <div className="flex-1 h-2 bg-gray-200 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-500 ${color}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className={`text-xs font-semibold w-12 text-right ${
        score >= 7 ? 'text-green-600' : score >= 4 ? 'text-yellow-600' : 'text-red-500'
      }`}>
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
  return (
    <button
      type="button"
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerLeave={onPointerUp}
      disabled={disabled}
      className={`w-20 h-20 rounded-full flex items-center justify-center text-white transition-all select-none touch-none ${
        isProcessing
          ? 'bg-gray-400 cursor-wait'
          : isRecording
          ? 'bg-red-500 scale-110 shadow-lg shadow-red-200'
          : 'bg-brand-600 hover:bg-brand-700 shadow-md'
      } disabled:opacity-50 disabled:cursor-not-allowed`}
    >
      {isProcessing ? (
        <div className="w-6 h-6 border-3 border-white border-t-transparent rounded-full animate-spin" />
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
  const { isDemo, tenant } = useTenant();
  const { session, error: sessionError, startCall, submitTurn, endCall, reset } = useCallSession();
  const { isRecording, audioBlob, error: recorderError, startRecording, stopRecording } = useAudioRecorder();
  const [isProcessing, setIsProcessing] = useState(false);
  const audioRef = useRef<HTMLAudioElement>(null);

  const { data: usageSummary } = useQuery({
    queryKey: ['usage-summary'],
    queryFn: () => usageApi.getSummary(),
    enabled: isDemo,
  });

  const callsUsedToday = (usageSummary?.today as { callsCompleted?: number } | null)?.callsCompleted ?? 0;
  const demoCallLimit = tenant?.demoLimits?.callsPerDay ?? 2;

  // When we get a new audioBlob after recording stops, submit it
  useEffect(() => {
    if (audioBlob && session.state === 'active') {
      void handleSubmitTurn(audioBlob);
    }
  }, [audioBlob]);

  const handleSubmitTurn = async (blob: Blob) => {
    setIsProcessing(true);
    try {
      const result = await submitTurn(blob);
      // Play prospect response audio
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
            <div className={`text-sm px-3 py-2 rounded-lg border ${
              callsUsedToday >= demoCallLimit
                ? 'bg-red-50 border-red-200 text-red-700'
                : 'bg-amber-50 border-amber-200 text-amber-700'
            }`}>
              {callsUsedToday}/{demoCallLimit} calls used today (demo limit)
            </div>
          </div>
        )}
        <SetupScreen onStart={startCall} />
      </>
    );
  }

  if (session.state === 'completed') {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center">
        <div className="w-16 h-16 rounded-full bg-green-100 flex items-center justify-center mx-auto mb-4">
          <svg className="w-8 h-8 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
          </svg>
        </div>
        <h2 className="text-xl font-bold text-gray-900 mb-2">Call ended</h2>
        <p className="text-sm text-gray-500 mb-6">
          {session.transcript.length} turns completed. Final warmth: {session.warmthScore.toFixed(1)}/10
        </p>
        <div className="flex gap-3 justify-center">
          <button
            onClick={reset}
            className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50"
          >
            New Call
          </button>
          <button
            onClick={handleGoToReport}
            className="px-4 py-2 text-sm font-medium text-white bg-brand-600 rounded-lg hover:bg-brand-700"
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
          <h2 className="text-sm font-semibold text-gray-900">
            {session.persona?.name} — {session.persona?.title}, {session.persona?.company}
          </h2>
          <p className="text-xs text-gray-500 capitalize">{session.callType?.replace(/_/g, ' ')}</p>
        </div>
        <button
          onClick={handleEndCall}
          className="px-3 py-1.5 text-xs font-medium text-red-600 border border-red-200 rounded-lg hover:bg-red-50"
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
        <div className="mb-4 bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-sm text-red-700">
          {sessionError ?? recorderError}
        </div>
      )}

      {/* Transcript */}
      <div className="bg-white rounded-2xl border border-gray-200 flex flex-col min-h-[400px] max-h-[500px] mb-6 overflow-hidden">
        <div className="px-4 py-3 border-b border-gray-100 bg-gray-50">
          <span className="text-xs font-medium text-gray-500">Transcript</span>
        </div>
        <TranscriptPanel transcript={session.transcript} />
      </div>

      {/* Controls */}
      <div className="flex flex-col items-center gap-3">
        <HoldToRecordButton
          onPointerDown={() => { void startRecording(); }}
          onPointerUp={() => { stopRecording(); }}
          isRecording={isRecording}
          isProcessing={isProcessingState}
          disabled={isProcessingState}
        />
        <p className="text-xs text-gray-400">
          {isProcessingState
            ? 'Processing your response...'
            : isRecording
            ? 'Recording... Release to send'
            : 'Hold to speak'}
        </p>
      </div>

      <audio ref={audioRef} className="hidden" />
    </div>
  );
}
