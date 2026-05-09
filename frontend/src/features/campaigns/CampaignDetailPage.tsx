import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { campaignApi } from '../../api/gateway';
import type { Campaign, CampaignContext } from '../../types';
import { SummaryView } from './components/SummaryView';
import { ContextField } from './components/ContextField';
import { TagsField } from './components/TagsField';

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
      <div className="flex items-center justify-center min-h-screen text-[#85a8ff] text-sm">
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
        className="text-sm text-[#85a8ff] hover:text-[#f0f4ff] mb-6 flex items-center gap-1 transition-colors"
      >
        ← All campaigns
      </button>

      {/* Title */}
      <div className="flex items-start justify-between gap-4 mb-6">
        <div>
          <h1 className="text-xl font-bold text-[#f0f4ff]">{campaign.name}</h1>
          {campaign.goal && (
            <p className="text-sm text-[#85a8ff] mt-1">{campaign.goal}</p>
          )}
        </div>
        <div className="flex gap-2 flex-shrink-0">
          <button
            onClick={() => navigate(`/campaigns/${id}/chat`)}
            className="px-3 py-1.5 text-xs text-[#85a8ff] border border-[rgba(77,120,255,0.2)] rounded-lg hover:text-[#f0f4ff] transition-colors"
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
          className="rounded-xl p-4 flex items-center gap-3 hover:bg-[rgba(77,120,255,0.2)] transition-colors group"
        >
          <div
            style={{ background: 'rgba(77,120,255,0.2)' }}
            className="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0"
          >
            <svg className="w-4 h-4 text-[#4d78ff]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </div>
          <div>
            <p className="text-sm font-semibold text-[#f0f4ff]">Find prospects</p>
            <p className="text-xs text-[#85a8ff]">Research companies & signals</p>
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
            <svg className="w-4 h-4 text-[#00c875]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
            </svg>
          </div>
          <div>
            <p className="text-sm font-semibold text-[#f0f4ff]">Practice this campaign</p>
            <p className="text-xs text-[#85a8ff]">Train with ICP-matched prospect</p>
          </div>
        </Link>
      </div>

      {/* Campaign brief */}
      {campaign.summary && (
        <div
          style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(77,120,255,0.12)' }}
          className="rounded-xl p-5 mb-6"
        >
          <h2 className="text-sm font-semibold text-[#f0f4ff] mb-3">Campaign brief</h2>
          <SummaryView summary={campaign.summary} />
        </div>
      )}

      {/* Context editor */}
      <div
        style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(77,120,255,0.12)' }}
        className="rounded-xl p-5"
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-[#f0f4ff]">Campaign context</h2>
          {!editMode ? (
            <button
              onClick={() => { setLocalCtx(campaign.context); setEditMode(true); }}
              className="text-xs text-[#85a8ff] hover:text-[#f0f4ff] px-3 py-1 border border-[rgba(77,120,255,0.2)] rounded-lg transition-colors"
            >
              Edit
            </button>
          ) : (
            <div className="flex gap-2">
              <button
                onClick={() => { setLocalCtx(null); setEditMode(false); }}
                className="text-xs text-[#85a8ff] hover:text-[#f0f4ff] px-3 py-1 transition-colors"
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
                  <span className="text-[#85a8ff] w-28 flex-shrink-0">{row.label}</span>
                  <span className="text-[#d0dcff]">{row.value}</span>
                </div>
              ))}
          </div>
        )}
      </div>
    </div>
  );
}
