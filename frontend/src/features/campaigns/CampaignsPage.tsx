import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { campaignApi } from '../../api/gateway';
import type { Campaign } from '../../types';

function StatusBadge({ status }: { status: Campaign['status'] }) {
  const styles = {
    draft: 'bg-[rgba(77,120,255,0.15)] text-[#85a8ff]',
    confirmed: 'bg-[rgba(0,180,100,0.15)] text-[#00c875]',
    active: 'bg-[rgba(0,180,255,0.15)] text-[#00b4ff]',
  };
  return (
    <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${styles[status]}`}>
      {status}
    </span>
  );
}

function CampaignCard({
  campaign,
  onDelete,
}: {
  campaign: Campaign;
  onDelete: (id: string) => void;
}) {
  const navigate = useNavigate();
  const isChat = !campaign.summary;
  const destination = isChat
    ? `/campaigns/${campaign.id}/chat`
    : `/campaigns/${campaign.id}`;

  return (
    <div
      style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(77,120,255,0.15)' }}
      className="rounded-xl p-5 flex flex-col gap-3"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <StatusBadge status={campaign.status} />
            <span className="text-xs text-[#85a8ff]">
              {new Date(campaign.updatedAt).toLocaleDateString()}
            </span>
          </div>
          <h3 className="text-[#f0f4ff] font-semibold truncate">{campaign.name}</h3>
          {campaign.goal && (
            <p className="text-sm text-[#85a8ff] mt-1 line-clamp-2">{campaign.goal}</p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 pt-1">
        <button
          onClick={() => navigate(destination)}
          style={{ background: 'linear-gradient(135deg, #0033e6, #00b4ff)' }}
          className="flex-1 py-1.5 rounded-lg text-sm font-medium text-white text-center"
        >
          {isChat ? 'Continue building' : 'View campaign'}
        </button>
        {!isChat && (
          <button
            onClick={() => navigate(`/train?campaignId=${campaign.id}`)}
            style={{ background: 'rgba(0,180,100,0.15)', color: '#00c875' }}
            className="flex-1 py-1.5 rounded-lg text-sm font-medium text-center hover:bg-[rgba(0,180,100,0.25)] transition-colors"
          >
            Practice
          </button>
        )}
        <button
          onClick={() => onDelete(campaign.id)}
          className="px-3 py-1.5 rounded-lg text-sm text-[#85a8ff] hover:text-red-400 hover:bg-[rgba(255,60,60,0.08)] transition-colors"
        >
          Delete
        </button>
      </div>
    </div>
  );
}

export function CampaignsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [goal, setGoal] = useState('');
  const [showForm, setShowForm] = useState(false);

  const { data: campaigns = [], isLoading } = useQuery({
    queryKey: ['campaigns'],
    queryFn: () => campaignApi.list(),
  });

  const createMutation = useMutation({
    mutationFn: (g: string) =>
      campaignApi.create({ name: 'New Campaign', goal: g }),
    onSuccess: (campaign) => {
      void queryClient.invalidateQueries({ queryKey: ['campaigns'] });
      navigate(`/campaigns/${campaign.id}/chat`);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => campaignApi.delete(id),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['campaigns'] }),
  });

  const handleCreate = () => {
    if (!goal.trim()) return;
    createMutation.mutate(goal.trim());
  };

  return (
    <div className="max-w-4xl mx-auto px-4 py-10">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-[#f0f4ff]">Campaigns</h1>
          <p className="text-sm text-[#85a8ff] mt-1">
            Build targeted outreach strategies with AI guidance.
          </p>
        </div>
        <button
          onClick={() => setShowForm((v) => !v)}
          style={{ background: 'linear-gradient(135deg, #0033e6, #00b4ff)' }}
          className="px-4 py-2 rounded-lg text-sm font-semibold text-white"
        >
          + New Campaign
        </button>
      </div>

      {/* New campaign form */}
      {showForm && (
        <div
          style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(77,120,255,0.2)' }}
          className="rounded-xl p-5 mb-6"
        >
          <p className="text-sm font-medium text-[#f0f4ff] mb-3">
            What are you trying to achieve with this campaign?
          </p>
          <textarea
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
            placeholder="e.g. We're expanding into LatAm and want to build our first targeted outbound campaign for the region."
            rows={3}
            style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(77,120,255,0.2)' }}
            className="w-full rounded-lg px-3 py-2 text-sm text-[#f0f4ff] placeholder-[#4a6080] resize-none outline-none focus:border-[rgba(77,120,255,0.5)] transition-colors"
          />
          <div className="flex gap-2 mt-3">
            <button
              onClick={handleCreate}
              disabled={!goal.trim() || createMutation.isPending}
              style={{ background: 'linear-gradient(135deg, #0033e6, #00b4ff)' }}
              className="px-4 py-2 rounded-lg text-sm font-semibold text-white disabled:opacity-50"
            >
              {createMutation.isPending ? 'Creating…' : 'Start building'}
            </button>
            <button
              onClick={() => { setShowForm(false); setGoal(''); }}
              className="px-4 py-2 rounded-lg text-sm text-[#85a8ff] hover:text-[#f0f4ff] transition-colors"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* List */}
      {isLoading ? (
        <div className="text-center text-[#85a8ff] py-16 text-sm">Loading campaigns…</div>
      ) : campaigns.length === 0 ? (
        <div className="text-center py-20">
          <div
            style={{ background: 'linear-gradient(135deg, #0033e6, #00b4ff)' }}
            className="w-14 h-14 rounded-2xl flex items-center justify-center mx-auto mb-4"
          >
            <svg className="w-7 h-7 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
            </svg>
          </div>
          <h2 className="text-[#f0f4ff] font-semibold text-lg mb-2">No campaigns yet</h2>
          <p className="text-sm text-[#85a8ff] mb-6 max-w-sm mx-auto">
            Start your first campaign and let AI help you build a targeted outreach strategy.
          </p>
          <button
            onClick={() => setShowForm(true)}
            style={{ background: 'linear-gradient(135deg, #0033e6, #00b4ff)' }}
            className="px-5 py-2.5 rounded-lg text-sm font-semibold text-white"
          >
            Build your first campaign
          </button>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {campaigns.map((c) => (
            <CampaignCard
              key={c.id}
              campaign={c}
              onDelete={(id) => deleteMutation.mutate(id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
