import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { apolloApi, aiApi } from '../../../api/gateway';
import type { Campaign, ApolloLeadCandidate, CampaignLead, ResearchResult } from '../../../types';
import { SignalCard } from '../../research/SignalCard';

// Apollo headcount range presets (organization_num_employees_ranges format "min,max").
const SIZE_PRESETS: { label: string; value: string }[] = [
  { label: '1-10', value: '1,10' },
  { label: '11-50', value: '11,50' },
  { label: '51-200', value: '51,200' },
  { label: '201-500', value: '201,500' },
  { label: '501-1000', value: '501,1000' },
  { label: '1001-5000', value: '1001,5000' },
  { label: '5000+', value: '5001,1000000' },
];

function splitCsv(v: string): string[] {
  return v.split(',').map((s) => s.trim()).filter(Boolean);
}

function keyFor(l: ApolloLeadCandidate): string {
  return l.apolloPersonId ?? `${l.fullName ?? ''}|${l.company ?? ''}`;
}

export function ApolloImportPanel({ campaign }: { campaign: Campaign }) {
  const { t } = useTranslation(['campaigns', 'research']);
  const queryClient = useQueryClient();
  const icp = campaign.context.icp;

  const [titles, setTitles] = useState((icp?.titles ?? []).join(', '));
  const [industries, setIndustries] = useState((icp?.industries ?? []).join(', '));
  const [locations, setLocations] = useState((icp?.geographies ?? []).join(', '));
  const [domains, setDomains] = useState('');
  const [sizes, setSizes] = useState<string[]>([]);

  const [results, setResults] = useState<ApolloLeadCandidate[]>([]);
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<string | null>(null);

  // Research results keyed by lead id, shown inline after running Research.
  const [research, setResearch] = useState<Record<string, ResearchResult>>({});
  const [researchingId, setResearchingId] = useState<string | null>(null);

  const { data: leadsResp } = useQuery({
    queryKey: ['campaign-leads', campaign.id],
    queryFn: () => apolloApi.listLeads(campaign.id),
  });
  const leads = leadsResp?.data ?? [];

  const searchMutation = useMutation({
    mutationFn: () =>
      apolloApi.search({
        titles: splitCsv(titles),
        industries: splitCsv(industries),
        locations: splitCsv(locations),
        domains: splitCsv(domains),
        companySizes: sizes,
        perPage: 25,
      }),
    onSuccess: (res) => {
      setResults(res.leads);
      setSelected({});
      setError(null);
    },
    onError: (e: unknown) => setError(e instanceof Error ? e.message : t('detail.apollo.searchError')),
  });

  const importMutation = useMutation({
    mutationFn: (toImport: ApolloLeadCandidate[]) => apolloApi.importLeads(campaign.id, toImport),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['campaign-leads', campaign.id] });
      setResults([]);
      setSelected({});
    },
    onError: (e: unknown) => setError(e instanceof Error ? e.message : t('detail.apollo.importError')),
  });

  const runResearch = async (lead: CampaignLead) => {
    if (!lead.company) return;
    setResearchingId(lead.id);
    setError(null);
    try {
      const res = await aiApi.research({
        company: lead.company,
        prospectName: lead.fullName ?? undefined,
        prospectUrl: lead.linkedinUrl ?? undefined,
        campaignId: campaign.id,
      });
      setResearch((prev) => ({ ...prev, [lead.id]: res.data }));
      if (res.runId) {
        try {
          await apolloApi.linkResearchRun(campaign.id, lead.id, res.runId);
        } catch {
          // non-fatal: the research itself is persisted and attached to the campaign
        }
      }
      void queryClient.invalidateQueries({ queryKey: ['campaign-research', campaign.id] });
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : t('detail.apollo.researchError'));
    } finally {
      setResearchingId(null);
    }
  };

  const selectedLeads = results.filter((l) => selected[keyFor(l)]);

  const inputClass =
    'w-full px-3 py-2 bg-surface-input/60 border border-brand/20 text-content-primary placeholder-content-faint rounded-lg text-sm focus:outline-hidden focus:ring-2 focus:ring-brand-500';

  return (
    <div className="space-y-4">
      <p className="text-xs text-content-muted">{t('detail.apollo.intro')}</p>

      {/* Search filters */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Field label={t('detail.apollo.titles')}>
          <input className={inputClass} value={titles} onChange={(e) => setTitles(e.target.value)} placeholder="VP Sales, Head of Growth" />
        </Field>
        <Field label={t('detail.apollo.industries')}>
          <input className={inputClass} value={industries} onChange={(e) => setIndustries(e.target.value)} placeholder="SaaS, Fintech" />
        </Field>
        <Field label={t('detail.apollo.locations')}>
          <input className={inputClass} value={locations} onChange={(e) => setLocations(e.target.value)} placeholder="United States, Germany" />
        </Field>
        <Field label={t('detail.apollo.domains')}>
          <input className={inputClass} value={domains} onChange={(e) => setDomains(e.target.value)} placeholder="stripe.com, datadoghq.com" />
        </Field>
      </div>

      <div>
        <span className="block text-xs font-medium text-content-secondary mb-1">{t('detail.apollo.companySize')}</span>
        <div className="flex flex-wrap gap-1.5">
          {SIZE_PRESETS.map((p) => {
            const on = sizes.includes(p.value);
            return (
              <button
                key={p.value}
                type="button"
                onClick={() => setSizes((s) => (on ? s.filter((v) => v !== p.value) : [...s, p.value]))}
                className={`text-xs px-2.5 py-1 rounded-full border transition-colors ${on ? 'bg-brand-600 text-white border-brand-600' : 'border-brand/20 text-content-muted hover:text-content-primary'}`}
              >
                {p.label}
              </button>
            );
          })}
        </div>
      </div>

      <button
        onClick={() => searchMutation.mutate()}
        disabled={searchMutation.isPending}
        className="px-4 py-2 bg-brand-600 text-white text-sm font-medium rounded-lg hover:bg-brand-700 disabled:opacity-50"
      >
        {searchMutation.isPending ? t('detail.apollo.searching') : t('detail.apollo.search')}
      </button>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-sm text-red-700">{error}</div>
      )}

      {/* Search results */}
      {results.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs text-content-muted">{t('detail.apollo.resultsCount', { count: results.length })}</span>
            <button
              onClick={() => importMutation.mutate(selectedLeads)}
              disabled={selectedLeads.length === 0 || importMutation.isPending}
              className="text-xs px-3 py-1.5 bg-brand-600 text-white rounded-lg hover:bg-brand-700 disabled:opacity-40"
            >
              {t('detail.apollo.importSelected', { count: selectedLeads.length })}
            </button>
          </div>
          <ul className="divide-y divide-brand/10 border border-brand/10 rounded-lg">
            {results.map((l) => {
              const k = keyFor(l);
              return (
                <li key={k} className="flex items-center gap-3 px-3 py-2">
                  <input
                    type="checkbox"
                    checked={!!selected[k]}
                    onChange={(e) => setSelected((s) => ({ ...s, [k]: e.target.checked }))}
                    className="accent-brand-600"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm text-content-primary truncate">{l.fullName ?? '—'}</div>
                    <div className="text-xs text-content-muted truncate">
                      {[l.title, l.company].filter(Boolean).join(' · ')}
                      {l.location ? ` — ${l.location}` : ''}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* Imported leads */}
      <div>
        <h3 className="text-xs font-semibold text-content-primary mb-2">{t('detail.apollo.imported')} ({leads.length})</h3>
        {leads.length === 0 ? (
          <p className="text-sm text-content-muted">{t('detail.apollo.noLeads')}</p>
        ) : (
          <ul className="space-y-2">
            {leads.map((l) => (
              <li key={l.id} className="border border-brand/10 rounded-lg px-3 py-2">
                <div className="flex items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="text-sm text-content-primary truncate">{l.fullName ?? '—'}</div>
                    <div className="text-xs text-content-muted truncate">
                      {[l.title, l.company].filter(Boolean).join(' · ')}
                    </div>
                  </div>
                  {l.researchRunId && !research[l.id] && (
                    <span className="text-xs text-[#00b4ff]">{t('detail.apollo.researched')}</span>
                  )}
                  <button
                    onClick={() => runResearch(l)}
                    disabled={researchingId === l.id || !l.company}
                    className="text-xs px-3 py-1.5 border border-brand/30 text-brand rounded-lg hover:bg-brand/10 disabled:opacity-40"
                  >
                    {researchingId === l.id ? t('detail.apollo.researching') : t('detail.apollo.research')}
                  </button>
                </div>
                {research[l.id] && (
                  <div className="mt-2 space-y-2">
                    {research[l.id].companyOverview && (
                      <p className="text-xs text-[#d0dcff]">{research[l.id].companyOverview}</p>
                    )}
                    {research[l.id].signals.map((s, i) => (
                      <SignalCard key={i} signal={s} />
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-xs font-medium text-content-secondary mb-1">{label}</label>
      {children}
    </div>
  );
}
