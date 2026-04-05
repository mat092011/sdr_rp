import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { SignalCard } from './SignalCard';
import { aiApi, usageApi } from '../../api/gateway';
import { useTenant } from '../../contexts/TenantContext';
import type { ResearchResult, Signal } from '../../types';

export function ResearchPage() {
  const { tenant, isDemo } = useTenant();
  const navigate = useNavigate();
  const [company, setCompany] = useState('');
  const [prospectUrl, setProspectUrl] = useState('');
  const [result, setResult] = useState<ResearchResult | null>(null);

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
    navigate('/generate', { state: { signal } });
  };

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <div className="mb-6 flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Prospect Research</h1>
          <p className="text-sm text-gray-500 mt-1">
            Surface buying signals and outreach angles for any company.
          </p>
        </div>

        {isDemo && (
          <div className="flex-shrink-0 ml-4 text-right">
            <div
              className={`text-sm font-medium px-3 py-1.5 rounded-lg border ${
                researchesUsedToday >= demoResearchLimit
                  ? 'bg-red-50 border-red-200 text-red-700'
                  : 'bg-amber-50 border-amber-200 text-amber-700'
              }`}
            >
              {researchesUsedToday}/{demoResearchLimit} researches used today
            </div>
            <p className="text-xs text-gray-400 mt-1">Demo limit</p>
          </div>
        )}
      </div>

      {/* Search form */}
      <div className="bg-white rounded-2xl border border-gray-200 p-6 mb-6">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Company name <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                placeholder="Acme Corp"
                className="w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Prospect LinkedIn URL <span className="text-gray-400 font-normal">(optional)</span>
              </label>
              <input
                type="url"
                value={prospectUrl}
                onChange={(e) => setProspectUrl(e.target.value)}
                placeholder="https://linkedin.com/in/..."
                className="w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>
          </div>

          {researchMutation.error && (
            <div className="bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-sm text-red-700">
              {(researchMutation.error as Error).message}
            </div>
          )}

          <button
            type="submit"
            disabled={researchMutation.isPending || !company.trim()}
            className="w-full sm:w-auto px-6 py-2.5 bg-brand-600 text-white text-sm font-semibold rounded-lg hover:bg-brand-700 disabled:opacity-50 transition-colors flex items-center gap-2"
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
          <div className="bg-white rounded-2xl border border-gray-200 p-6">
            <div className="h-4 bg-gray-200 rounded w-1/3 mb-3" />
            <div className="h-3 bg-gray-200 rounded w-full mb-2" />
            <div className="h-3 bg-gray-200 rounded w-4/5" />
          </div>
          {[1, 2, 3].map((i) => (
            <div key={i} className="bg-white rounded-xl border border-gray-200 p-4">
              <div className="h-3 bg-gray-200 rounded w-1/4 mb-3" />
              <div className="h-3 bg-gray-200 rounded w-full mb-2" />
              <div className="h-3 bg-gray-200 rounded w-3/4" />
            </div>
          ))}
        </div>
      )}

      {/* Results */}
      {result && !researchMutation.isPending && (
        <div className="space-y-4">
          {/* Company overview */}
          <div className="bg-white rounded-2xl border border-gray-200 p-6">
            <div className="flex items-center gap-2 mb-3">
              <h2 className="text-lg font-semibold text-gray-900">{result.company}</h2>
            </div>
            <p className="text-sm text-gray-700 leading-relaxed mb-3">{result.companyOverview}</p>
            {result.outreachAngle && (
              <div className="bg-brand-50 border border-brand-100 rounded-lg px-3 py-2">
                <p className="text-xs font-semibold text-brand-700 uppercase tracking-wide mb-1">Recommended angle</p>
                <p className="text-sm text-brand-800">{result.outreachAngle}</p>
              </div>
            )}
          </div>

          {/* Signals */}
          {result.signals.length > 0 ? (
            <div>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-gray-900">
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
            <div className="text-center py-8 text-sm text-gray-400 bg-white rounded-xl border border-gray-200">
              No buying signals found for this company.
            </div>
          )}
        </div>
      )}

      {!result && !researchMutation.isPending && (
        <div className="bg-gray-50 rounded-2xl border border-dashed border-gray-300 p-12 flex flex-col items-center justify-center text-center gap-2">
          <svg className="w-8 h-8 text-gray-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <p className="text-sm text-gray-400">Enter a company name above to surface buying signals</p>
        </div>
      )}
    </div>
  );
}
