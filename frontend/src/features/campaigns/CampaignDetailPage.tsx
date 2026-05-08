import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { campaignApi } from '../../api/gateway';
import type { Campaign, CampaignContext } from '../../types';

function SummaryView({ summary }: { summary: string }) {
  const lines = summary.split('\n');
  return (
    <div className="space-y-1 text-sm text-theme-secondary leading-relaxed">
      {lines.map((line, i) => {
        if (line.startsWith('## ')) return <p key={i} className="font-bold text-theme-text text-base mt-4 mb-1 first:mt-0">{line.slice(3)}</p>;
        if (line.startsWith('# ')) return <p key={i} className="font-bold text-theme-text text-lg mt-4 mb-1 first:mt-0">{line.slice(2)}</p>;
        if (line.startsWith('- ') || line.startsWith('* ')) return <p key={i} className="pl-3 before:content-['•'] before:mr-2 before:text-brand-400 dark:text-brand-400">{line.slice(2)}</p>;
        if (line === '') return <div key={i} className="h-1.5" />;
        return <p key={i}>{line}</p>;
      })}
    </div>
  );
}

function ContextField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div>
      <label className="text-xs font-medium text-theme-secondary uppercase tracking-wide block mb-1">
        {label}
      </label>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={2}
        style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(77,120,255,0.18)' }}
        className="w-full rounded-lg px-3 py-2 text-sm text-theme-text resize-none outline-none focus:border-[rgba(77,120,255,0.45)] transition-colors"
      />
    </div>
  );
}

function TagsField({
  label,
  tags,
  onChange,
}: {
  label: string;
  tags: string[];
  onChange: (v: string[]) => void;
}) {
  const [draft, setDraft] = useState('');

  const addTag = () => {
    const t = draft.trim();
    if (t && !tags.includes(t)) onChange([...tags, t]);
    setDraft('');
  };

  return (
    <div>
      <label className="text-xs font-medium text-theme-secondary uppercase tracking-wide block mb-1">
        {label}
      </label>
      <div className="flex flex-wrap gap-1.5 mb-2">
        {tags.map((t) => (
          <span
            key={t}
            style={{ background: 'var(--bg-panel-border)', border: '1px solid rgba(77,120,255,0.25)' }}
            className="text-xs text-theme-secondary px-2 py-0.5 rounded-full flex items-center gap-1"
          >
            {t}
            <button
              onClick={() => onChange(tags.filter((x) => x !== t))}
              className="hover:text-theme-danger transition-colors leading-none"
            >
              ×
            </button>
          </span>
        ))}
      </div>
      <div className="flex gap-2">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addTag(); } }}
          placeholder="Add and press Enter"
          style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(77,120,255,0.18)' }}
          className="flex-1 rounded-lg px-3 py-1.5 text-sm text-theme-text placeholder-[#4a6080] outline-none focus:border-[rgba(77,120,255,0.45)] transition-colors"
        />
        <button
          onClick={addTag}
          className="px-3 py-1.5 text-xs text-theme-secondary hover:text-theme-text border border-theme-panel-border rounded-lg transition-colors"
        >
          Add
        </button>
      </div>
    </div>
  );
}

export function CampaignDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [editMode, setEditMode] = useState(false);
  const [localCtx, setLocalCtx] = useState<CampaignContext | null>(null);

  const { data: campaign, isLoading } = useQuery<Campaign>({
    queryKey: ['campaign', id],
    queryFn: () => campaignApi.get(id!),
    enabled: !!id,
  });

  useEffect(() => {
    if (campaign && !localCtx) setLocalCtx(campaign.context);
  }, [campaign]);

  const saveMutation = useMutation({
    mutationFn: () =>
      campaignApi.update(id!, { context: localCtx ?? undefined }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['campaign', id] });
      setEditMode(false);
    },
  });

  if (isLoading || !campaign) {
    return (
      <div className="flex items-center justify-center min-h-screen text-theme-secondary text-sm">
        Loading campaign…
      </div>
    );
  }

  const ctx = localCtx ?? campaign.context;

  const updateCtx = (patch: Partial<CampaignContext>) =>
    setLocalCtx((prev) => ({ ...(prev ?? campaign.context), ...patch }));

  const updateIcp = (patch: Partial<CampaignContext['icp']>) =>
    setLocalCtx((prev) => ({
      ...(prev ?? campaign.context),
      icp: { ...(prev ?? campaign.context).icp, ...patch },
    }));

  return (
    <div className="max-w-3xl mx-auto px-4 py-8">
      {/* Back */}
      <button
        onClick={() => navigate('/campaigns')}
        className="text-sm text-theme-secondary hover:text-theme-text mb-6 flex items-center gap-1 transition-colors"
      >
        ← All campaigns
      </button>

      {/* Title */}
      <div className="flex items-start justify-between gap-4 mb-6">
        <div>
          <h1 className="text-xl font-bold text-theme-text">{campaign.name}</h1>
          {campaign.goal && (
            <p className="text-sm text-theme-secondary mt-1">{campaign.goal}</p>
          )}
        </div>
        <div className="flex gap-2 flex-shrink-0">
          <button
            onClick={() => navigate(`/campaigns/${id}/chat`)}
            className="px-3 py-1.5 text-xs text-theme-secondary border border-theme-panel-border rounded-lg hover:text-theme-text transition-colors"
          >
            View chat
          </button>
        </div>
      </div>

      {/* Action buttons */}
      <div className="grid grid-cols-2 gap-3 mb-8">
        <Link
          to={`/research?campaignId=${id}`}
          style={{ background: 'rgba(77,120,255,0.12)', border: '1px solid rgba(77,120,255,0.25)' }}
          className="rounded-xl p-4 flex items-center gap-3 hover:bg-theme-alpha-20 transition-colors group"
        >
          <div
            style={{ background: 'rgba(77,120,255,0.2)' }}
            className="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0"
          >
            <svg className="w-4 h-4 text-brand-400 dark:text-brand-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </div>
          <div>
            <p className="text-sm font-semibold text-theme-text">Find prospects</p>
            <p className="text-xs text-theme-secondary">Research companies & signals</p>
          </div>
        </Link>

        <Link
          to={`/train?campaignId=${id}`}
          style={{ background: 'rgba(0,180,100,0.08)', border: '1px solid rgba(0,180,100,0.2)' }}
          className="rounded-xl p-4 flex items-center gap-3 hover:bg-[rgba(0,180,100,0.14)] transition-colors group"
        >
          <div
            style={{ background: 'rgba(0,180,100,0.15)' }}
            className="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0"
          >
            <svg className="w-4 h-4 text-theme-success" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
            </svg>
          </div>
          <div>
            <p className="text-sm font-semibold text-theme-text">Practice this campaign</p>
            <p className="text-xs text-theme-secondary">Train with ICP-matched prospect</p>
          </div>
        </Link>
      </div>

      {/* Campaign brief */}
      {campaign.summary && (
        <div
          style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(77,120,255,0.12)' }}
          className="rounded-xl p-5 mb-6"
        >
          <h2 className="text-sm font-semibold text-theme-text mb-3">Campaign brief</h2>
          <SummaryView summary={campaign.summary} />
        </div>
      )}

      {/* Context editor */}
      <div
        style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(77,120,255,0.12)' }}
        className="rounded-xl p-5"
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-theme-text">Campaign context</h2>
          {!editMode ? (
            <button
              onClick={() => { setLocalCtx(campaign.context); setEditMode(true); }}
              className="text-xs text-theme-secondary hover:text-theme-text px-3 py-1 border border-theme-panel-border rounded-lg transition-colors"
            >
              Edit
            </button>
          ) : (
            <div className="flex gap-2">
              <button
                onClick={() => { setLocalCtx(null); setEditMode(false); }}
                className="text-xs text-theme-secondary hover:text-theme-text px-3 py-1 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => saveMutation.mutate()}
                disabled={saveMutation.isPending}
                style={{ background: 'linear-gradient(135deg, #0033e6, #00b4ff)' }}
                className="text-xs text-white px-3 py-1 rounded-lg disabled:opacity-50"
              >
                {saveMutation.isPending ? 'Saving…' : 'Save'}
              </button>
            </div>
          )}
        </div>

        {editMode ? (
          <div className="space-y-4">
            <ContextField
              label="Product name"
              value={ctx.productName ?? ''}
              onChange={(v) => updateCtx({ productName: v })}
            />
            <ContextField
              label="What it does"
              value={ctx.productDescription ?? ''}
              onChange={(v) => updateCtx({ productDescription: v })}
            />
            <TagsField
              label="Key capabilities"
              tags={ctx.productCapabilities}
              onChange={(v) => updateCtx({ productCapabilities: v })}
            />
            <TagsField
              label="Pain points solved"
              tags={ctx.painPoints}
              onChange={(v) => updateCtx({ painPoints: v })}
            />
            <ContextField
              label="Average contract value"
              value={ctx.averageContractValue ?? ''}
              onChange={(v) => updateCtx({ averageContractValue: v })}
            />
            <ContextField
              label="Deal cycle length"
              value={ctx.dealCycleLength ?? ''}
              onChange={(v) => updateCtx({ dealCycleLength: v })}
            />
            <TagsField
              label="ICP — industries"
              tags={ctx.icp.industries}
              onChange={(v) => updateIcp({ industries: v })}
            />
            <TagsField
              label="ICP — company sizes"
              tags={ctx.icp.companySizes}
              onChange={(v) => updateIcp({ companySizes: v })}
            />
            <TagsField
              label="ICP — buyer titles"
              tags={ctx.icp.titles}
              onChange={(v) => updateIcp({ titles: v })}
            />
            <TagsField
              label="ICP — geographies"
              tags={ctx.icp.geographies}
              onChange={(v) => updateIcp({ geographies: v })}
            />
            <ContextField
              label="What has previously worked"
              value={ctx.bestPractices ?? ''}
              onChange={(v) => updateCtx({ bestPractices: v })}
            />
            <TagsField
              label="Common objections"
              tags={ctx.commonObjections}
              onChange={(v) => updateCtx({ commonObjections: v })}
            />
            <ContextField
              label="Competitive landscape"
              value={ctx.competitiveLandscape ?? ''}
              onChange={(v) => updateCtx({ competitiveLandscape: v })}
            />
            <ContextField
              label="Preferred outreach tone"
              value={ctx.toneStyle ?? ''}
              onChange={(v) => updateCtx({ toneStyle: v })}
            />
          </div>
        ) : (
          <div className="space-y-3 text-sm">
            {[
              { label: 'Product', value: ctx.productName },
              { label: 'Description', value: ctx.productDescription },
              { label: 'Capabilities', value: ctx.productCapabilities.join(', ') },
              { label: 'Pain points', value: ctx.painPoints.join(', ') },
              { label: 'ACV', value: ctx.averageContractValue },
              { label: 'Deal cycle', value: ctx.dealCycleLength },
              { label: 'Industries', value: ctx.icp.industries.join(', ') },
              { label: 'Company sizes', value: ctx.icp.companySizes.join(', ') },
              { label: 'Buyer titles', value: ctx.icp.titles.join(', ') },
              { label: 'Geographies', value: ctx.icp.geographies.join(', ') },
              { label: 'Best practices', value: ctx.bestPractices },
              { label: 'Objections', value: ctx.commonObjections.join(', ') },
              { label: 'Competition', value: ctx.competitiveLandscape },
              { label: 'Tone', value: ctx.toneStyle },
            ]
              .filter((row) => row.value)
              .map((row) => (
                <div key={row.label} className="flex gap-3">
                  <span className="text-theme-secondary w-28 flex-shrink-0">{row.label}</span>
                  <span className="text-theme-secondary">{row.value}</span>
                </div>
              ))}
          </div>
        )}
      </div>
    </div>
  );
}
