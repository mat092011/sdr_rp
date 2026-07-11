import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../contexts/AuthContext';
import { usageApi, campaignApi } from '../../api/gateway';
import { qk } from '../../api/queryKeys';
import { USER_CONTENT_QUERY } from '../../api/queryDefaults';
import { ConfirmDialog } from '../../components/ui';
import type { UsageDaily, CallType, Difficulty, CampaignStatus, Campaign } from '../../types';
import { CircleGoalMeter } from './components/CircleGoalMeter';
import { GoalModal } from './components/GoalModal';
import { useGoals } from './components/goals';
import { CallHistorySection } from './components/CallHistorySection';
import { CampaignCard } from '../campaigns/components/CampaignCard';

const ACTIVE_CAMPAIGN_STATUSES: CampaignStatus[] = ['draft', 'confirmed', 'active'];

// ─── Constants ───────────────────────────────────────────────────────────────

const CARD_BG = {
  background: 'rgb(var(--surface-card) / 0.6)',
  border: '1px solid rgb(var(--brand-rgb) / 0.15)',
  backdropFilter: 'blur(16px)',
  WebkitBackdropFilter: 'blur(16px)',
};

const DIFFICULTIES_BASE: { id: Difficulty; color: string; active: string; border: string; activeBorder: string; text: string }[] = [
  { id: 1, color: 'rgb(var(--ok-rgb) / 0.1)', active: 'rgb(var(--ok-rgb) / 0.22)', border: '1px solid rgb(var(--ok-rgb) / 0.2)', activeBorder: '1px solid rgb(var(--ok-rgb) / 0.55)', text: 'rgb(var(--ok-text))' },
  { id: 2, color: 'rgb(var(--warn-rgb) / 0.1)', active: 'rgb(var(--warn-rgb) / 0.22)', border: '1px solid rgb(var(--warn-rgb) / 0.2)', activeBorder: '1px solid rgb(var(--warn-rgb) / 0.55)', text: 'rgb(var(--warn-text))' },
  { id: 3, color: 'rgb(var(--bad-rgb) / 0.1)', active: 'rgb(var(--bad-rgb) / 0.22)', border: '1px solid rgb(var(--bad-rgb) / 0.2)', activeBorder: '1px solid rgb(var(--bad-rgb) / 0.55)', text: 'rgb(var(--bad-text))' },
];

function sumField(rows: UsageDaily[], field: keyof UsageDaily): number {
  return rows.reduce((acc, row) => acc + (Number(row[field]) || 0), 0);
}

function lastN(rows: UsageDaily[], n: number): UsageDaily[] {
  return rows.slice(-n);
}

// ─── Dashboard Page ──────────────────────────────────────────────────────────

export function DashboardPage() {
  const { t } = useTranslation(['dashboard', 'campaigns']);
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [callType, setCallType] = useState<CallType>('cold_call');
  const [difficulty, setDifficulty] = useState<Difficulty>(2);
  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Campaign | null>(null);

  const { goals, save: saveGoals } = useGoals(user?.id ?? '');

  const callTypes: { id: CallType; label: string }[] = [
    { id: 'cold_call', label: t('callTypes.cold_call') },
    { id: 'discovery', label: t('callTypes.discovery') },
    { id: 'demo', label: t('callTypes.demo') },
    { id: 'closing', label: t('callTypes.closing') },
    { id: 'negotiation', label: t('callTypes.negotiation') },
  ];

  const difficultyLabels: Record<Difficulty, string> = {
    1: t('difficulty.warm'),
    2: t('difficulty.realistic'),
    3: t('difficulty.brutal'),
  };

  const { data: summary } = useQuery({
    queryKey: qk.usageSummary,
    queryFn: () => usageApi.getSummary(),
    enabled: !!user,
    ...USER_CONTENT_QUERY,
  });

  const { data: campaigns = [] } = useQuery({
    queryKey: ['campaigns'],
    queryFn: () => campaignApi.list(),
    enabled: !!user,
  });
  const activeCampaigns = campaigns.filter((c) => ACTIVE_CAMPAIGN_STATUSES.includes(c.status)).slice(0, 5);

  const deleteMutation = useMutation({
    mutationFn: (id: string) => campaignApi.delete(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['campaigns'] });
      setDeleteTarget(null);
    },
  });

  const today = summary?.today;
  const last30 = summary?.last30Days ?? [];

  const dailyProgress = today?.callsCompleted ?? 0;
  const weeklyProgress = sumField(lastN(last30, 7), 'callsCompleted');
  const monthlyProgress = sumField(last30, 'callsCompleted');

  const firstName = (user?.user_metadata?.full_name as string | undefined)?.split(' ')[0] ?? t('greetingFallback');

  const handleStartCall = () => {
    navigate('/train', { state: { callType, difficulty } });
  };

  return (
    <div style={{ minHeight: '100vh' }}>
      <main className="max-w-[min(1200px,92%)] mx-auto px-[clamp(1rem,2.5vw,2rem)] py-8 space-y-6">

        {/* Greeting */}
        <div>
          <h1 className="text-2xl font-bold" style={{ color: 'rgb(var(--text-primary))' }}>{t('greeting', { name: firstName })}</h1>
          <p className="text-sm mt-0.5" style={{ color: 'rgb(var(--text-muted))' }}>{t('subtitle')}</p>
        </div>

        {/* ── Active Campaigns ──────────────────────────────────────────── */}
        <section className="rounded-2xl p-5 space-y-4" style={CARD_BG}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold" style={{ color: 'rgb(var(--text-primary))' }}>{t('activeCampaigns.title')}</h2>
            <div className="flex gap-2">
              <button
                onClick={() => navigate('/campaigns?tab=history')}
                className="text-xs px-3 py-1.5 rounded-lg transition-colors"
                style={{ background: 'rgb(var(--brand-rgb) / 0.08)', border: '1px solid rgb(var(--brand-rgb) / 0.2)', color: 'rgb(var(--text-muted))' }}
              >
                {t('activeCampaigns.historyButton')}
              </button>
              <button
                onClick={() => navigate('/campaigns?new=1')}
                style={{ background: 'var(--brand-gradient)' }}
                className="text-xs px-3 py-1.5 rounded-lg font-semibold text-white"
              >
                {t('activeCampaigns.newButton')}
              </button>
            </div>
          </div>
          {activeCampaigns.length === 0 ? (
            <p className="text-sm" style={{ color: 'rgb(var(--text-muted))' }}>{t('activeCampaigns.empty')}</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {activeCampaigns.map((c) => (
                <CampaignCard
                  key={c.id}
                  campaign={c}
                  onDelete={(id) => setDeleteTarget(campaigns.find((x) => x.id === id) ?? null)}
                />
              ))}
            </div>
          )}
        </section>

        {/* ── Train Hero ─────────────────────────────────────────────────── */}
        <section className="rounded-2xl p-6 space-y-5" style={CARD_BG}>
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold" style={{ color: 'rgb(var(--text-primary))' }}>{t('simulator.title')}</h2>
            <span
              className="text-xs px-2.5 py-1 rounded-full font-medium"
              style={{ background: 'rgb(var(--brand-600-rgb) / 0.18)', border: '1px solid rgb(var(--accent-rgb) / 0.3)', color: 'rgb(var(--text-muted))' }}
            >
              {t('simulator.aiPowered')}
            </span>
          </div>

          {/* Call type */}
          <div>
            <p className="text-xs font-medium mb-2" style={{ color: 'rgb(var(--text-muted))' }}>{t('simulator.callType')}</p>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
              {callTypes.map((ct) => (
                <button
                  key={ct.id}
                  type="button"
                  onClick={() => setCallType(ct.id)}
                  className="py-2 px-2 rounded-lg text-xs font-medium transition-all text-center"
                  style={{
                    background: callType === ct.id ? 'rgb(var(--brand-600-rgb) / 0.22)' : 'rgb(var(--surface-page) / 0.5)',
                    border: callType === ct.id ? '1px solid rgb(var(--accent-rgb) / 0.5)' : '1px solid rgb(var(--brand-rgb) / 0.15)',
                    color: callType === ct.id ? 'rgb(var(--text-primary))' : 'rgb(var(--text-muted))',
                  }}
                >
                  {ct.label}
                </button>
              ))}
            </div>
          </div>

          {/* Difficulty */}
          <div>
            <p className="text-xs font-medium mb-2" style={{ color: 'rgb(var(--text-muted))' }}>{t('simulator.difficulty')}</p>
            <div className="grid grid-cols-3 gap-2">
              {DIFFICULTIES_BASE.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setDifficulty(d.id)}
                  className="py-2.5 px-3 rounded-lg text-sm font-semibold transition-all"
                  style={{
                    background: difficulty === d.id ? d.active : d.color,
                    border: difficulty === d.id ? d.activeBorder : d.border,
                    color: difficulty === d.id ? 'rgb(var(--text-primary))' : d.text,
                  }}
                >
                  {difficultyLabels[d.id]}
                </button>
              ))}
            </div>
          </div>

          {/* CTA */}
          <button
            onClick={handleStartCall}
            className="w-full py-3.5 rounded-xl text-sm font-semibold text-white transition-all hover:opacity-90 active:scale-[0.99]"
            style={{
              background: 'var(--brand-gradient)',
              boxShadow: '0 4px 24px rgb(var(--brand-600-rgb) / 0.4)',
            }}
          >
            {t('simulator.startCta')}
          </button>
        </section>

        {/* ── Goals + Recent calls ───────────────────────────────────────── */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">

          {/* Goals */}
          <section className="rounded-2xl p-5 space-y-4" style={CARD_BG}>
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold" style={{ color: 'rgb(var(--text-primary))' }}>{t('goals.title')}</h2>
              <button
                onClick={() => setGoalModalOpen(true)}
                className="text-xs px-2.5 py-1 rounded-lg transition-colors"
                style={{ background: 'rgb(var(--brand-rgb) / 0.1)', border: '1px solid rgb(var(--brand-rgb) / 0.2)', color: 'rgb(var(--text-muted))' }}
              >
                {t('goals.edit')}
              </button>
            </div>
            <div className="flex items-center justify-around">
              <CircleGoalMeter label={t('goals.daily')} current={dailyProgress} target={goals.daily} />
              <CircleGoalMeter label={t('goals.weekly')} current={weeklyProgress} target={goals.weekly} />
              <CircleGoalMeter label={t('goals.monthly')} current={monthlyProgress} target={goals.monthly} />
            </div>
          </section>

          {/* Quick links */}
          <section className="rounded-2xl p-5 space-y-3" style={CARD_BG}>
            <h2 className="text-sm font-semibold" style={{ color: 'rgb(var(--text-primary))' }}>{t('tools.title')}</h2>
            <div className="space-y-2">
              {[
                { to: '/generate', label: t('tools.generate.label'), desc: t('tools.generate.desc') },
                { to: '/research', label: t('tools.research.label'), desc: t('tools.research.desc') },
              ].map((item) => (
                <button
                  key={item.to}
                  onClick={() => navigate(item.to)}
                  className="w-full flex items-center justify-between px-4 py-3 rounded-xl transition-all hover:opacity-80"
                  style={{ background: 'rgb(var(--surface-page) / 0.5)', border: '1px solid rgb(var(--brand-rgb) / 0.12)' }}
                >
                  <div className="text-left">
                    <p className="text-sm font-medium" style={{ color: 'rgb(var(--text-primary))' }}>{item.label}</p>
                    <p className="text-xs" style={{ color: 'rgb(var(--text-muted))' }}>{item.desc}</p>
                  </div>
                  <span style={{ color: 'var(--brand)' }}>›</span>
                </button>
              ))}
            </div>
          </section>
        </div>

        {/* ── Call History ──────────────────────────────────────────────── */}
        <section className="space-y-3">
          <h2 className="text-sm font-semibold" style={{ color: 'rgb(var(--text-primary))' }}>{t('recentCalls')}</h2>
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

      {deleteTarget && (
        <ConfirmDialog
          title={t('card.deleteConfirm.title', { ns: 'campaigns' })}
          body={t('card.deleteConfirm.body', { ns: 'campaigns', name: deleteTarget.name })}
          confirmLabel={t('card.deleteConfirm.confirm', { ns: 'campaigns' })}
          cancelLabel={t('card.deleteConfirm.cancel', { ns: 'campaigns' })}
          isPending={deleteMutation.isPending}
          onConfirm={() => deleteMutation.mutate(deleteTarget.id)}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </div>
  );
}
