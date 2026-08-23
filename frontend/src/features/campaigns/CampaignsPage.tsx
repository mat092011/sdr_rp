import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { campaignApi, aiApi } from '../../api/gateway';
import { Spinner, ConfirmDialog } from '../../components/ui';
import { Tabs } from '../../components/ui/base';
import type { Campaign, CampaignStatus } from '../../types';
import { CampaignCard } from './components/CampaignCard';

type Tab = 'active' | 'history';

const ACTIVE_STATUSES: CampaignStatus[] = ['draft', 'confirmed', 'active'];

export function CampaignsPage() {
  const { t } = useTranslation('campaigns');
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialTab: Tab = searchParams.get('tab') === 'history' ? 'history' : 'active';
  const [tab, setTab] = useState<Tab>(initialTab);
  const [wizardOpen, setWizardOpen] = useState(searchParams.get('new') === '1');
  const [deleteTarget, setDeleteTarget] = useState<Campaign | null>(null);

  useEffect(() => {
    if (searchParams.get('new') === '1' && !wizardOpen) setWizardOpen(true);
    const paramTab = searchParams.get('tab');
    if (paramTab === 'history' || paramTab === 'active') {
      if (paramTab !== tab) setTab(paramTab);
    }
  }, [searchParams, tab, wizardOpen]);

  const { data: campaigns = [], isLoading } = useQuery({
    queryKey: ['campaigns'],
    queryFn: () => campaignApi.list(),
  });

  const filtered = campaigns.filter((c) =>
    tab === 'active' ? ACTIVE_STATUSES.includes(c.status) : c.status === 'completed',
  );

  const deleteMutation = useMutation({
    mutationFn: (id: string) => campaignApi.delete(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['campaigns'] });
      setDeleteTarget(null);
    },
  });

  const switchTab = (next: Tab) => {
    setTab(next);
    const params = new URLSearchParams(searchParams);
    params.set('tab', next);
    setSearchParams(params, { replace: true });
  };

  const handleCloseWizard = () => {
    setWizardOpen(false);
    const params = new URLSearchParams(searchParams);
    params.delete('new');
    setSearchParams(params, { replace: true });
  };

  const list = isLoading ? (
    <div className="py-16 text-center text-label text-content-muted">{t('loading')}</div>
  ) : filtered.length === 0 ? (
    tab === 'active' ? (
      <EmptyState onCreate={() => setWizardOpen(true)} />
    ) : (
      <div className="py-16 text-center text-label text-content-muted">{t('historyEmpty')}</div>
    )
  ) : (
    <div className="grid gap-4 sm:grid-cols-2">
      {filtered.map((c) => (
        <CampaignCard
          key={c.id}
          campaign={c}
          onDelete={(id) => setDeleteTarget(campaigns.find((x) => x.id === id) ?? null)}
        />
      ))}
    </div>
  );

  return (
    <div className="mx-auto w-[min(960px,92%)] py-8">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-heading font-semibold text-content-primary">{t('title')}</h1>
          <p className="mt-0.5 text-label text-content-muted">{t('subtitle')}</p>
        </div>
        <button
          onClick={() => setWizardOpen(true)}
          style={{ background: 'var(--brand-gradient)' }}
          className="whitespace-nowrap rounded-control px-4 py-2 text-label font-semibold text-white transition-opacity hover:opacity-90"
        >
          {t('newCampaign')}
        </button>
      </div>

      {/* Real tabs (A5). The pair of buttons this replaces had no tablist, no arrow keys and no
          association with the list below it — it looked like a tab strip and was two buttons. */}
      <Tabs.Root value={tab} onValueChange={(next) => switchTab(next as Tab)}>
        <Tabs.List className="mb-5">
          {(['active', 'history'] as Tab[]).map((id) => (
            <Tabs.Tab key={id} value={id}>
              {t(`tabs.${id}`)}
            </Tabs.Tab>
          ))}
          <Tabs.Indicator />
        </Tabs.List>

        {wizardOpen && <CreateCampaignWizard onClose={handleCloseWizard} />}

        {(['active', 'history'] as Tab[]).map((id) => (
          <Tabs.Panel key={id} value={id}>
            {tab === id && list}
          </Tabs.Panel>
        ))}
      </Tabs.Root>

      {deleteTarget && (
        <ConfirmDialog
          title={t('card.deleteConfirm.title')}
          body={t('card.deleteConfirm.body', { name: deleteTarget.name })}
          confirmLabel={t('card.deleteConfirm.confirm')}
          cancelLabel={t('card.deleteConfirm.cancel')}
          isPending={deleteMutation.isPending}
          onConfirm={() => deleteMutation.mutate(deleteTarget.id)}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </div>
  );
}

function EmptyState({ onCreate }: { onCreate: () => void }) {
  const { t } = useTranslation('campaigns');
  return (
    <div className="text-center py-20">
      <div
        style={{ background: 'var(--brand-gradient)' }}
        className="w-14 h-14 rounded-2xl flex items-center justify-center mx-auto mb-4"
      >
        <svg className="w-7 h-7 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
        </svg>
      </div>
      <h2 className="text-content-primary font-semibold text-lg mb-2">{t('empty.title')}</h2>
      <p className="text-sm text-content-muted mb-6 max-w-sm mx-auto">{t('empty.body')}</p>
      <button
        onClick={onCreate}
        style={{ background: 'var(--brand-gradient)' }}
        className="px-5 py-2.5 rounded-lg text-sm font-semibold text-white"
      >
        {t('empty.cta')}
      </button>
    </div>
  );
}

// ─── Create Campaign Wizard ──────────────────────────────────────────────────

type WizardStep = 'inputs' | 'creating' | 'done' | 'error';

function CreateCampaignWizard({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation('campaigns');
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [step, setStep] = useState<WizardStep>('inputs');
  const [goal, setGoal] = useState('');
  const [name, setName] = useState('');
  const [targetCompany, setTargetCompany] = useState('');
  const [prospectUrl, setProspectUrl] = useState('');
  const [createdCampaign, setCreatedCampaign] = useState<Campaign | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [skipResearch, setSkipResearch] = useState(false);

  const canContinue = goal.trim().length > 0 && targetCompany.trim().length > 0;

  const runCreate = async () => {
    setStep('creating');
    setErrorMessage(null);
    try {
      const campaignName = name.trim() || `${targetCompany.trim()} outreach`;
      const campaign = await campaignApi.create({ name: campaignName, goal: goal.trim() });
      setCreatedCampaign(campaign);

      if (!skipResearch) {
        try {
          await aiApi.research({
            company: targetCompany.trim(),
            prospectUrl: prospectUrl.trim() || undefined,
            campaignId: campaign.id,
          });
        } catch (err) {
          // Campaign exists; research failure is recoverable from detail page.
          console.warn('Research persistence failed', err);
        }
      }

      void queryClient.invalidateQueries({ queryKey: ['campaigns'] });
      setStep('done');
    } catch (err) {
      setErrorMessage((err as Error).message || 'Failed to create campaign');
      setStep('error');
    }
  };

  const openCampaign = () => {
    if (createdCampaign) navigate(`/campaigns/${createdCampaign.id}`);
  };

  return (
    <div className="mb-6 space-y-4 rounded-card border border-brand-border bg-surface-card/60 p-5">
      {step === 'inputs' && (
        <>
          <div>
            <h2 className="text-base font-semibold text-content-primary">{t('wizard.step1Title')}</h2>
            <p className="text-sm text-content-muted mt-1">{t('wizard.step1Subtitle')}</p>
          </div>

          <Field
            label={t('wizard.goalLabel')}
            value={goal}
            onChange={setGoal}
            placeholder={t('goalPlaceholder')}
            multiline
          />
          <Field
            label={t('wizard.targetCompany')}
            value={targetCompany}
            onChange={setTargetCompany}
            placeholder={t('wizard.targetCompanyPlaceholder')}
          />
          <Field
            label={t('wizard.prospectUrl')}
            value={prospectUrl}
            onChange={setProspectUrl}
            placeholder={t('wizard.prospectUrlPlaceholder')}
          />
          <Field
            label={t('wizard.campaignName')}
            value={name}
            onChange={setName}
            placeholder={t('wizard.campaignNamePlaceholder')}
          />

          <label className="flex items-center gap-2 text-xs text-content-muted cursor-pointer select-none">
            <input
              type="checkbox"
              checked={skipResearch}
              onChange={(e) => setSkipResearch(e.target.checked)}
              className="rounded-sm"
            />
            {t('wizard.step2Skip')}
          </label>

          <div className="flex gap-2 pt-1">
            <button
              onClick={runCreate}
              disabled={!canContinue}
              style={{ background: 'var(--brand-gradient)' }}
              className="px-4 py-2 rounded-lg text-sm font-semibold text-white disabled:opacity-50"
            >
              {t('wizard.continue')}
            </button>
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-sm text-content-muted hover:text-content-primary transition-colors"
            >
              {t('cancel')}
            </button>
          </div>
        </>
      )}

      {step === 'creating' && (
        <div className="py-6 text-center space-y-3">
          <Spinner size="lg" className="mx-auto" />
          <h2 className="text-base font-semibold text-content-primary">{t('wizard.step2Title')}</h2>
          <p className="text-sm text-content-muted">
            {t('wizard.step2Subtitle', { company: targetCompany })}
          </p>
        </div>
      )}

      {step === 'done' && createdCampaign && (
        <div className="py-4 text-center space-y-3">
          <h2 className="text-base font-semibold text-content-primary">{createdCampaign.name}</h2>
          <p className="text-sm text-content-muted">{t('wizard.step3Subtitle')}</p>
          <button
            onClick={openCampaign}
            style={{ background: 'var(--brand-gradient)' }}
            className="px-5 py-2 rounded-lg text-sm font-semibold text-white"
          >
            {t('wizard.createCampaign')} →
          </button>
        </div>
      )}

      {step === 'error' && (
        <div className="py-4 space-y-3">
          <p className="rounded-control border border-danger-border bg-danger-surface px-3 py-2 text-label text-danger-on">{errorMessage}</p>
          <div className="flex gap-2">
            <button
              onClick={runCreate}
              style={{ background: 'var(--brand-gradient)' }}
              className="px-4 py-2 rounded-lg text-sm font-semibold text-white"
            >
              {t('wizard.step2Retry')}
            </button>
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-sm text-content-muted hover:text-content-primary transition-colors"
            >
              {t('cancel')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  multiline,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  multiline?: boolean;
}) {
  // Was `rgba(255,255,255,0.05)` over a white card in the light theme: a field with no visible
  // background at all.
  const sharedClass =
    'w-full rounded-control border border-brand-border bg-surface-input/70 px-3 py-2 text-label text-content-primary placeholder-content-faint outline-hidden transition-colors focus:border-brand';
  return (
    <div className="space-y-1">
      <label className="text-caption font-medium text-content-muted">{label}</label>
      {multiline ? (
        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          rows={3}
          className={`${sharedClass} resize-none`}
        />
      ) : (
        <input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className={sharedClass}
        />
      )}
    </div>
  );
}
