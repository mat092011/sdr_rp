import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../../contexts/AuthContext';
import { usageApi } from '../../api/gateway';
import { qk } from '../../api/queryKeys';
import { USER_CONTENT_QUERY } from '../../api/queryDefaults';
import type { UsageDaily } from '../../types';
import { CircleGoalMeter } from './components/CircleGoalMeter';
import { GoalModal, useGoals } from './components/GoalModal';
import { FeatureCard, IconPhone, IconEnvelope, IconBriefcase, IconSearch } from './components/FeatureCard';
import { StatCard } from './components/StatCard';
import { CallHistorySection } from './components/CallHistorySection';

// ─── Goals progress helpers ──────────────────────────────────────────────────

function sumField(rows: UsageDaily[], field: keyof UsageDaily): number {
  return rows.reduce((acc, row) => acc + (Number(row[field]) || 0), 0);
}

function lastN(rows: UsageDaily[], n: number): UsageDaily[] {
  return rows.slice(-n);
}

// ─── Dashboard Page ──────────────────────────────────────────────────────────

type Tab = 'dashboard' | 'statistics';

export function DashboardPage() {
  const { user } = useAuth();
  const [tab, setTab] = useState<Tab>('dashboard');
  const [goalModalOpen, setGoalModalOpen] = useState(false);

  const { goals, save: saveGoals } = useGoals(user?.id ?? '');

  const { data: summary } = useQuery({
    queryKey: qk.usageSummary,
    queryFn: () => usageApi.getSummary(),
    enabled: !!user,
    ...USER_CONTENT_QUERY,
  });

  const { data: stats } = useQuery({
    queryKey: qk.usageStats,
    queryFn: () => usageApi.getStats(),
    enabled: !!user,
    ...USER_CONTENT_QUERY,
  });

  const today = summary?.today;
  const last30 = summary?.last30Days ?? [];

  const dailyProgress = today?.callsCompleted ?? 0;
  const weeklyProgress = sumField(lastN(last30, 7), 'callsCompleted');
  const monthlyProgress = sumField(last30, 'callsCompleted');

  const CARD_BG = {
    background: 'rgba(8,16,48,0.6)',
    border: '1px solid rgba(77,120,255,0.15)',
    backdropFilter: 'blur(16px)',
    WebkitBackdropFilter: 'blur(16px)',
  };

  const tabCls = (t: Tab) =>
    `px-5 py-2 rounded-xl text-sm font-medium transition-all ${
      tab === t
        ? 'text-[#f0f4ff]'
        : 'text-[#85a8ff] hover:text-[#f0f4ff]'
    }`;

  return (
    <div style={{ minHeight: '100vh' }}>
      <main className="max-w-4xl mx-auto px-4 py-8">
        {/* Tab bar */}
        <div
          className="inline-flex gap-1 rounded-2xl p-1 mb-8"
          style={{ background: 'rgba(8,16,48,0.6)', border: '1px solid rgba(77,120,255,0.15)' }}
        >
          <button
            className={tabCls('dashboard')}
            style={tab === 'dashboard' ? { background: 'rgba(0,51,230,0.25)', border: '1px solid rgba(0,120,255,0.35)' } : {}}
            onClick={() => setTab('dashboard')}
          >
            Dashboard
          </button>
          <button
            className={tabCls('statistics')}
            style={tab === 'statistics' ? { background: 'rgba(0,51,230,0.25)', border: '1px solid rgba(0,120,255,0.35)' } : {}}
            onClick={() => setTab('statistics')}
          >
            Statistics
          </button>
        </div>

        {/* ── Dashboard tab ─────────────────────────────────────────── */}
        {tab === 'dashboard' && (
          <div className="space-y-8">
            {/* Goals section */}
            <section className="rounded-2xl p-6 space-y-5" style={CARD_BG}>
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold" style={{ color: '#f0f4ff' }}>Goals</h2>
                  <p className="text-xs mt-0.5" style={{ color: '#85a8ff' }}>Calls completed this period</p>
                </div>
                <button
                  onClick={() => setGoalModalOpen(true)}
                  className="flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg transition-colors"
                  style={{ background: 'rgba(77,120,255,0.1)', border: '1px solid rgba(77,120,255,0.2)', color: '#85a8ff' }}
                >
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                  </svg>
                  Set Goals
                </button>
              </div>

              <div className="flex items-center justify-around py-2">
                <CircleGoalMeter label="Daily" current={dailyProgress} target={goals.daily} />
                <CircleGoalMeter label="Weekly" current={weeklyProgress} target={goals.weekly} />
                <CircleGoalMeter label="Monthly" current={monthlyProgress} target={goals.monthly} />
              </div>
            </section>

            {/* Feature cards */}
            <section className="space-y-3">
              <h2 className="text-base font-semibold" style={{ color: '#f0f4ff' }}>Quick Access</h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <FeatureCard
                  to="/train"
                  label="Train"
                  description="Simulate sales calls"
                  icon={<IconPhone />}
                />
                <FeatureCard
                  to="/generate"
                  label="Generate Email"
                  description="Create cold emails"
                  icon={<IconEnvelope />}
                />
                <FeatureCard
                  to="/campaigns"
                  label="Campaigns"
                  description="Manage campaigns"
                  icon={<IconBriefcase />}
                />
                <FeatureCard
                  to="/research"
                  label="Research"
                  description="Research prospects"
                  icon={<IconSearch />}
                />
              </div>
            </section>
          </div>
        )}

        {/* ── Statistics tab ────────────────────────────────────────── */}
        {tab === 'statistics' && (
          <div className="space-y-8">
            {/* Stat cards */}
            <section className="space-y-3">
              <h2 className="text-base font-semibold" style={{ color: '#f0f4ff' }}>Overview</h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <StatCard
                  label="Total Calls"
                  value={stats?.totalCalls ?? '—'}
                  color="#4d78ff"
                />
                <StatCard
                  label="Successful Calls"
                  value={stats?.successfulCalls ?? '—'}
                  color="#4ade80"
                />
                <StatCard
                  label="Emails Generated"
                  value={stats?.totalEmails ?? '—'}
                  color="#a78bfa"
                />
              </div>
            </section>

            {/* Call history */}
            <section className="space-y-3">
              <h2 className="text-base font-semibold" style={{ color: '#f0f4ff' }}>Call History</h2>
              <CallHistorySection />
            </section>
          </div>
        )}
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
