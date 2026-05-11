import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { SignalCard } from './SignalCard';
import { aiApi, usageApi, campaignApi } from '../../api/gateway';
import { useTenant } from '../../contexts/TenantContext';
import type { ResearchResult, Signal } from '../../types';

const CARD_STYLE = {
  background: 'rgba(8, 16, 48, 0.6)',
  border: '1px solid rgba(77, 120, 255, 0.15)',
  backdropFilter: 'blur(16px)',
  WebkitBackdropFilter: 'blur(16px)',
};

const INPUT_STYLE = {
  background: 'rgba(3, 11, 26, 0.7)',
  border: '1px solid rgba(77, 120, 255, 0.3)',
  color: '#f0f4ff',
};

export function ResearchPage() {
  const { tenant, isDemo } = useTenant();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const campaignId = searchParams.get('campaignId') ?? undefined;
  const [company, setCompany] = useState('');
  const [prospectUrl, setProspectUrl] = useState('');
  const [result, setResult] = useState<ResearchResult | null>(null);

  const { data: campaign } = useQuery({
    queryKey: ['campaign', campaignId],
    queryFn: () => campaignApi.get(campaignId!),
    enabled: !!campaignId,
  });

  const { data: usageSummary } = useQuery({
    queryKey: ['usage-summary'],
    queryFn: () => usageApi.getSummary(),
    enabled: isDemo,
  });

  const researchesUsedToday = (usageSummary?.today as { signalsResearched?: number } | null)?.signalsResearched ?? 0;
  const demoResearchLimit = tenant?.demoLimits?.researchesPerDay ?? 5;

  const researchMutation = useMutation({
    mutationFn: () =>
      aiApi.research({
        company,
        prospectUrl: prospectUrl || undefined,
        campaignId,
      }),
    onSuccess: (data) => {
      setResult(data.data);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setResult(null);
    researchMutation.mutate();
  };

  const handleUseSignal = (signal: Signal) => {
    navigate('/generate', { state: { signal, campaignId } });
  };

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <div className="mb-6 flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#f0f4ff]">Prospect Research</h1>
          <p className="text-sm text-[#85a8ff] mt-1">
            Surface buying signals and outreach angles for any company.
          </p>
        </div>

        {isDemo && (
          <div className="flex-shrink-0 ml-4 text-right">
            <div
              className={`text-sm font-medium px-3 py-1.5 rounded-lg ${
                researchesUsedToday >= demoResearchLimit ? 'text-red-300' : 'text-amber-300'
              }`}
              style={{
                background: researchesUsedToday >= demoResearchLimit
                  ? 'rgba(220, 38, 38, 0.15)'
                  : 'rgba(217, 119, 6, 0.15)',
                border: researchesUsedToday >= demoResearchLimit
                  ? '1px solid rgba(220, 38, 38, 0.3)'
                  : '1px solid rgba(217, 119, 6, 0.3)',
              }}
            >
              {researchesUsedToday}/{demoResearchLimit} researches used today
            </div>
            <p className="text-xs text-[#4d78ff] mt-1">Demo limit</p>
          </div>
        )}
      </div>

      {campaign && (
        <div
          className="mb-6 rounded-xl px-4 py-3"
          style={{ background: 'rgba(0, 51, 230, 0.12)', border: '1px solid rgba(0, 51, 230, 0.3)' }}
        >
          <p className="text-xs font-semibold text-[#85a8ff] uppercase tracking-wide mb-1">
            Campaign context active — {campaign.name}
          </p>
          <p className="text-sm text-[#b9cdff]">
            Signals will be tailored to{campaign.context.productName ? ` selling ${campaign.context.productName}` : ' your campaign'}.
          </p>
        </div>
      )}

      {/* Search form */}
      <div className="rounded-2xl p-6 mb-6" style={CARD_STYLE}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#85a8ff] mb-1">
                Company name <span className="text-red-400">*</span>
              </label>
              <input
                type="text"
                required
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                placeholder="Acme Corp"
                className="w-full px-3 py-2.5 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#0033e6] placeholder-[#3a5299]"
                style={INPUT_STYLE}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#85a8ff] mb-1">
                Prospect LinkedIn URL <span className="text-[#3a5299] font-normal">(optional)</span>
              </label>
              <input
                type="url"
                value={prospectUrl}
                onChange={(e) => setProspectUrl(e.target.value)}
                placeholder="https://linkedin.com/in/..."
                className="w-full px-3 py-2.5 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#0033e6] placeholder-[#3a5299]"
                style={INPUT_STYLE}
              />
            </div>
          </div>

          {researchMutation.error && (
            <div
              className="rounded-lg px-3 py-2 text-sm text-red-300"
              style={{ background: 'rgba(220, 38, 38, 0.1)', border: '1px solid rgba(220, 38, 38, 0.25)' }}
            >
              {(researchMutation.error as Error).message}
            </div>
          )}

          <button
            type="submit"
            disabled={researchMutation.isPending || !company.trim()}
            className="w-full sm:w-auto px-6 py-2.5 text-white text-sm font-semibold rounded-lg disabled:opacity-50 transition-all flex items-center gap-2"
            style={{
              background: 'linear-gradient(135deg, #0033e6, #00b4ff)',
              boxShadow: '0 4px 16px rgba(0, 51, 230, 0.3)',
            }}
          >
            {researchMutation.isPending ? (
              <>
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                Researching...
              </>
            ) : (
              <>
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
                Research Company
              </>
            )}
          </button>
        </form>
      </div>

      {/* Loading skeleton */}
      {researchMutation.isPending && (
        <div className="space-y-4 animate-pulse">
          <div className="rounded-2xl p-6" style={CARD_STYLE}>
            <div className="h-4 rounded w-1/3 mb-3" style={{ background: 'rgba(77, 120, 255, 0.1)' }} />
            <div className="h-3 rounded w-full mb-2" style={{ background: 'rgba(77, 120, 255, 0.08)' }} />
            <div className="h-3 rounded w-4/5" style={{ background: 'rgba(77, 120, 255, 0.08)' }} />
          </div>
          {[1, 2, 3].map((i) => (
            <div key={i} className="rounded-xl p-4" style={CARD_STYLE}>
              <div className="h-3 rounded w-1/4 mb-3" style={{ background: 'rgba(77, 120, 255, 0.1)' }} />
              <div className="h-3 rounded w-full mb-2" style={{ background: 'rgba(77, 120, 255, 0.08)' }} />
              <div className="h-3 rounded w-3/4" style={{ background: 'rgba(77, 120, 255, 0.08)' }} />
            </div>
          ))}
        </div>
      )}

      {/* Results */}
      {result && !researchMutation.isPending && (
        <div className="space-y-4">
          {/* Company overview */}
          <div className="rounded-2xl p-6" style={CARD_STYLE}>
            <div className="flex items-center gap-2 mb-3">
              <h2 className="text-lg font-semibold text-[#f0f4ff]">{result.company}</h2>
            </div>
            <p className="text-sm text-[#b9cdff] leading-relaxed mb-3">{result.companyOverview}</p>
            {result.outreachAngle && (
              <div
                className="rounded-lg px-3 py-2"
                style={{ background: 'rgba(0, 51, 230, 0.12)', border: '1px solid rgba(0, 51, 230, 0.25)' }}
              >
                <p className="text-xs font-semibold text-[#85a8ff] uppercase tracking-wide mb-1">
                  Recommended angle
                </p>
                <p className="text-sm text-[#b9cdff]">{result.outreachAngle}</p>
              </div>
            )}
          </div>

          {/* Signals */}
          {result.signals.length > 0 ? (
            <div>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-[#f0f4ff]">
                  {result.signals.length} buying signal{result.signals.length !== 1 ? 's' : ''} found
                </h3>
              </div>
              <div className="space-y-3">
                {result.signals.map((signal, i) => (
                  <SignalCard key={i} signal={signal} onUse={handleUseSignal} />
                ))}
              </div>
            </div>
          ) : (
            <div
              className="text-center py-8 text-sm text-[#4d78ff] rounded-xl"
              style={CARD_STYLE}
            >
              No buying signals found for this company.
            </div>
          )}
        </div>
      )}

      {!result && !researchMutation.isPending && (
        <div
          className="rounded-2xl p-12 flex flex-col items-center justify-center text-center gap-2"
          style={{
            background: 'rgba(3, 11, 26, 0.4)',
            border: '1px dashed rgba(77, 120, 255, 0.25)',
          }}
        >
          <svg className="w-8 h-8 text-[#4d78ff]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <p className="text-sm text-[#4d78ff]">Enter a company name above to surface buying signals</p>
        </div>
      )}
    </div>
  );
}
