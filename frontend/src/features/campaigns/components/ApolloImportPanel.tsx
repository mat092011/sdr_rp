import { useId, useState } from 'react';
import { Button, buttonClass } from '../../../components/ui';
import { inputClass } from '../../../lib/styles';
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

  const sizeLabelId = useId();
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

  return (
    <div className="space-y-4">
      <p className="max-w-[65ch] text-label text-content-muted">{t('detail.apollo.intro')}</p>

      {/* Search filters */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Field label={t('detail.apollo.titles')}>
          <input className={`w-full ${inputClass}`} value={titles} onChange={(e) => setTitles(e.target.value)} placeholder="VP Sales, Head of Growth" />
        </Field>
        <Field label={t('detail.apollo.industries')}>
          <input className={`w-full ${inputClass}`} value={industries} onChange={(e) => setIndustries(e.target.value)} placeholder="SaaS, Fintech" />
        </Field>
        <Field label={t('detail.apollo.locations')}>
          <input className={`w-full ${inputClass}`} value={locations} onChange={(e) => setLocations(e.target.value)} placeholder="United States, Germany" />
        </Field>
        <Field label={t('detail.apollo.domains')}>
          <input className={`w-full ${inputClass}`} value={domains} onChange={(e) => setDomains(e.target.value)} placeholder="stripe.com, datadoghq.com" />
        </Field>
      </div>

      <div>
        <span id={sizeLabelId} className="mb-1.5 block text-label font-medium text-content-secondary">{t('detail.apollo.companySize')}</span>
        <div role="group" aria-labelledby={sizeLabelId} className="flex flex-wrap gap-1.5">
          {SIZE_PRESETS.map((p) => {
            const on = sizes.includes(p.value);
            return (
              <button
                key={p.value}
                type="button"
                onClick={() => setSizes((s) => (on ? s.filter((v) => v !== p.value) : [...s, p.value]))}
                aria-pressed={on}
                className={buttonClass({ variant: 'toggle', size: 'sm', pill: true, className: 'tabular-nums' })}
              >
                {p.label}
              </button>
            );
          })}
        </div>
      </div>

      <Button onClick={() => searchMutation.mutate()} disabled={searchMutation.isPending} aria-busy={searchMutation.isPending}>
        {searchMutation.isPending ? t('detail.apollo.searching') : t('detail.apollo.search')}
      </Button>

      {error && (
        <div role="alert" className="rounded-card border border-danger-border bg-danger-surface px-3 py-2 text-label text-danger-on">{error}</div>
      )}

      {/* Search results */}
      {results.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-caption text-content-muted">{t('detail.apollo.resultsCount', { count: results.length })}</span>
            <Button size="sm" onClick={() => importMutation.mutate(selectedLeads)} disabled={selectedLeads.length === 0 || importMutation.isPending}>
              {t('detail.apollo.importSelected', { count: selectedLeads.length })}
            </Button>
          </div>
          <ul className="divide-y divide-brand-border rounded-card border border-brand-border">
            {results.map((l) => {
              const k = keyFor(l);
              return (
                <li key={k}>
                  <label className="flex cursor-pointer items-center gap-3 px-3 py-2 transition-colors hover:bg-brand-surface">
                  <input
                    type="checkbox"
                    checked={!!selected[k]}
                    onChange={(e) => setSelected((s) => ({ ...s, [k]: e.target.checked }))}
                    className="size-4 accent-brand-600"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-label text-content-primary">{l.fullName ?? '—'}</div>
                    <div className="truncate text-caption text-content-muted">
                      {[l.title, l.company].filter(Boolean).join(' · ')}
                      {l.location ? ` — ${l.location}` : ''}
                    </div>
                  </div>
                  </label>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* Imported leads */}
      <div>
        <h3 className="mb-2 text-label font-semibold text-content-primary">{t('detail.apollo.imported')} ({leads.length})</h3>
        {leads.length === 0 ? (
          <p className="text-label text-content-muted">{t('detail.apollo.noLeads')}</p>
        ) : (
          <ul className="space-y-2">
            {leads.map((l) => (
              <li key={l.id} className="rounded-card border border-brand-border px-3 py-2">
                <div className="flex items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-label text-content-primary">{l.fullName ?? '—'}</div>
                    <div className="truncate text-caption text-content-muted">
                      {[l.title, l.company].filter(Boolean).join(' · ')}
                    </div>
                  </div>
                  {l.researchRunId && !research[l.id] && (
                    <span className="text-caption font-medium text-info-on">{t('detail.apollo.researched')}</span>
                  )}
                  <Button variant="secondary" size="sm" onClick={() => runResearch(l)} disabled={researchingId === l.id || !l.company}>
                    {researchingId === l.id ? t('detail.apollo.researching') : t('detail.apollo.research')}
                  </Button>
                </div>
                {research[l.id] && (
                  <div className="mt-2 space-y-2">
                    {research[l.id].companyOverview && (
                      <p className="text-caption leading-relaxed text-content-secondary">{research[l.id].companyOverview}</p>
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

/** Wraps its control in the label, so the two are associated without threading ids through. */
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-label font-medium text-content-secondary">{label}</span>
      {children}
    </label>
  );
}
