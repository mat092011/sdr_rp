import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../../contexts/AuthContext';
import { usageApi } from '../../api/gateway';
import { qk } from '../../api/queryKeys';
import { USER_CONTENT_QUERY } from '../../api/queryDefaults';
import type { UsageDaily, CallType, Difficulty } from '../../types';
import { CircleGoalMeter } from './components/CircleGoalMeter';
import { GoalModal, useGoals } from './components/GoalModal';
import { CallHistorySection } from './components/CallHistorySection';

// ─── Constants ───────────────────────────────────────────────────────────────

const CARD_BG = {
  background: 'rgba(8,16,48,0.6)',
  border: '1px solid rgba(77,120,255,0.15)',
  backdropFilter: 'blur(16px)',
  WebkitBackdropFilter: 'blur(16px)',
};

const CALL_TYPES: { id: CallType; label: string }[] = [
  { id: 'cold_call', label: 'Cold Call' },
  { id: 'discovery', label: 'Discovery' },
  { id: 'demo', label: 'Product Demo' },
  { id: 'closing', label: 'Closing' },
  { id: 'negotiation', label: 'Negotiation' },
  { id: 'objection_handling', label: 'Objection Handling' },
];

const DIFFICULTIES: { id: Difficulty; label: string; color: string; active: string; border: string; activeBorder: string; text: string }[] = [
  { id: 1, label: 'Warm', color: 'rgba(34,197,94,0.1)', active: 'rgba(34,197,94,0.22)', border: '1px solid rgba(34,197,94,0.2)', activeBorder: '1px solid rgba(34,197,94,0.55)', text: '#4ade80' },
  { id: 2, label: 'Realistic', color: 'rgba(234,179,8,0.1)', active: 'rgba(234,179,8,0.22)', border: '1px solid rgba(234,179,8,0.2)', activeBorder: '1px solid rgba(234,179,8,0.55)', text: '#fbbf24' },
  { id: 3, label: 'Brutal', color: 'rgba(239,68,68,0.1)', active: 'rgba(239,68,68,0.22)', border: '1px solid rgba(239,68,68,0.2)', activeBorder: '1px solid rgba(239,68,68,0.55)', text: '#f87171' },
];

function sumField(rows: UsageDaily[], field: keyof UsageDaily): number {
  return rows.reduce((acc, row) => acc + (Number(row[field]) || 0), 0);
}

function lastN(rows: UsageDaily[], n: number): UsageDaily[] {
  return rows.slice(-n);
}

// ─── Dashboard Page ──────────────────────────────────────────────────────────

export function DashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [callType, setCallType] = useState<CallType>('cold_call');
  const [difficulty, setDifficulty] = useState<Difficulty>(2);
  const [goalModalOpen, setGoalModalOpen] = useState(false);

  const { goals, save: saveGoals } = useGoals(user?.id ?? '');

  const { data: summary } = useQuery({
    queryKey: qk.usageSummary,
    queryFn: () => usageApi.getSummary(),
    enabled: !!user,
    ...USER_CONTENT_QUERY,
  });

  const today = summary?.today;
  const last30 = summary?.last30Days ?? [];

  const dailyProgress = today?.callsCompleted ?? 0;
  const weeklyProgress = sumField(lastN(last30, 7), 'callsCompleted');
  const monthlyProgress = sumField(last30, 'callsCompleted');

  const firstName = (user?.user_metadata?.full_name as string | undefined)?.split(' ')[0] ?? 'there';

  const handleStartCall = () => {
    navigate('/train', { state: { callType, difficulty } });
  };

  return (
    <div style={{ minHeight: '100vh' }}>
      <main className="max-w-4xl mx-auto px-4 py-8 space-y-6">

        {/* Greeting */}
        <div>
          <h1 className="text-2xl font-bold" style={{ color: '#f0f4ff' }}>Hey, {firstName}</h1>
          <p className="text-sm mt-0.5" style={{ color: '#85a8ff' }}>Pick a call type and start training.</p>
        </div>

        {/* ── Train Hero ─────────────────────────────────────────────────── */}
        <section className="rounded-2xl p-6 space-y-5" style={CARD_BG}>
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold" style={{ color: '#f0f4ff' }}>Call Simulator</h2>
            <span
              className="text-xs px-2.5 py-1 rounded-full font-medium"
              style={{ background: 'rgba(0,51,230,0.18)', border: '1px solid rgba(0,120,255,0.3)', color: '#85a8ff' }}
            >
              AI-powered
            </span>
          </div>

          {/* Call type */}
          <div>
            <p className="text-xs font-medium mb-2" style={{ color: '#85a8ff' }}>Call type</p>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {CALL_TYPES.map((ct) => (
                <button
                  key={ct.id}
                  type="button"
                  onClick={() => setCallType(ct.id)}
                  className="py-2 px-2 rounded-lg text-xs font-medium transition-all text-center"
                  style={{
                    background: callType === ct.id ? 'rgba(0,51,230,0.22)' : 'rgba(3,11,26,0.5)',
                    border: callType === ct.id ? '1px solid rgba(0,120,255,0.5)' : '1px solid rgba(77,120,255,0.15)',
                    color: callType === ct.id ? '#f0f4ff' : '#85a8ff',
                  }}
                >
                  {ct.label}
                </button>
              ))}
            </div>
          </div>

          {/* Difficulty */}
          <div>
            <p className="text-xs font-medium mb-2" style={{ color: '#85a8ff' }}>Prospect difficulty</p>
            <div className="grid grid-cols-3 gap-2">
              {DIFFICULTIES.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setDifficulty(d.id)}
                  className="py-2.5 px-3 rounded-lg text-sm font-semibold transition-all"
                  style={{
                    background: difficulty === d.id ? d.active : d.color,
                    border: difficulty === d.id ? d.activeBorder : d.border,
                    color: difficulty === d.id ? '#f0f4ff' : d.text,
                  }}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>

          {/* CTA */}
          <button
            onClick={handleStartCall}
            className="w-full py-3.5 rounded-xl text-sm font-semibold text-white transition-all hover:opacity-90 active:scale-[0.99]"
            style={{
              background: 'linear-gradient(135deg, #0033e6, #00b4ff)',
              boxShadow: '0 4px 24px rgba(0,51,230,0.4)',
            }}
          >
            Start Training →
          </button>
        </section>

        {/* ── Goals + Recent calls ───────────────────────────────────────── */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">

          {/* Goals */}
          <section className="rounded-2xl p-5 space-y-4" style={CARD_BG}>
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold" style={{ color: '#f0f4ff' }}>Goals</h2>
              <button
                onClick={() => setGoalModalOpen(true)}
                className="text-xs px-2.5 py-1 rounded-lg transition-colors"
                style={{ background: 'rgba(77,120,255,0.1)', border: '1px solid rgba(77,120,255,0.2)', color: '#85a8ff' }}
              >
                Edit
              </button>
            </div>
            <div className="flex items-center justify-around">
              <CircleGoalMeter label="Daily" current={dailyProgress} target={goals.daily} />
              <CircleGoalMeter label="Weekly" current={weeklyProgress} target={goals.weekly} />
              <CircleGoalMeter label="Monthly" current={monthlyProgress} target={goals.monthly} />
            </div>
          </section>

          {/* Quick links */}
          <section className="rounded-2xl p-5 space-y-3" style={CARD_BG}>
            <h2 className="text-sm font-semibold" style={{ color: '#f0f4ff' }}>Other tools</h2>
            <div className="space-y-2">
              {[
                { to: '/generate', label: 'Generate Email', desc: 'AI-written cold emails' },
                { to: '/campaigns', label: 'Campaigns', desc: 'Manage your campaigns' },
                { to: '/research', label: 'Research', desc: 'Prospect intelligence' },
              ].map((item) => (
                <button
                  key={item.to}
                  onClick={() => navigate(item.to)}
                  className="w-full flex items-center justify-between px-4 py-3 rounded-xl transition-all hover:opacity-80"
                  style={{ background: 'rgba(3,11,26,0.5)', border: '1px solid rgba(77,120,255,0.12)' }}
                >
                  <div className="text-left">
                    <p className="text-sm font-medium" style={{ color: '#f0f4ff' }}>{item.label}</p>
                    <p className="text-xs" style={{ color: '#85a8ff' }}>{item.desc}</p>
                  </div>
                  <span style={{ color: '#4d78ff' }}>›</span>
                </button>
              ))}
            </div>
          </section>
        </div>

        {/* ── Call History ──────────────────────────────────────────────── */}
        <section className="space-y-3">
          <h2 className="text-sm font-semibold" style={{ color: '#f0f4ff' }}>Recent calls</h2>
          <CallHistorySection limit={5} />
        </section>

      </main>

      {goalModalOpen && (
        <GoalModal
          goals={goals}
          onSave={saveGoals}
          onClose={() => setGoalModalOpen(false)}
        />
      )}
    </div>
  );
}
