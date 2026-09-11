import { useEffect, useId, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { campaignApi, aiApi } from '../../api/gateway';
import { Button, ConfirmDialog, PageHeader, Spinner } from '../../components/ui';
import { inputClass } from '../../lib/styles';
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
    <div role="status" aria-label={t('loading')} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {[0, 1].map((card) => (
        <div key={card} aria-hidden="true" className="animate-pulse space-y-3 rounded-panel border border-brand-border bg-surface-card/60 p-5">
          <div className="h-4 w-16 rounded-pill bg-brand/15" />
          <div className="h-3.5 w-2/3 rounded-pill bg-brand/15" />
          <div className="h-2.5 w-5/6 rounded-pill bg-brand/10" />
          <div className="h-8 w-28 rounded-control bg-brand/10" />
        </div>
      ))}
    </div>
  ) : filtered.length === 0 ? (
    tab === 'active' ? (
      <EmptyState onCreate={() => setWizardOpen(true)} />
    ) : (
      <p className="rounded-panel border border-dashed border-brand-border px-4 py-14 text-center text-label text-content-muted">{t('historyEmpty')}</p>
    )
  ) : (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
      <PageHeader
        className="mb-6"
        title={t('title')}
        description={t('subtitle')}
        actions={
          <Button onClick={() => setWizardOpen(true)} disabled={wizardOpen}>
            <svg className="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
              <path strokeLinecap="round" d="M12 5v14m-7-7h14" />
            </svg>
            {t('newCampaign')}
          </Button>
        }
      />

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
    <div className="rounded-panel border border-dashed border-brand-border px-4 py-16 text-center">
      <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-panel border border-brand-border bg-brand-surface text-brand-on">
        <svg className="size-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
        </svg>
      </div>
      <h2 className="mb-2 text-heading font-semibold text-content-primary">{t('empty.title')}</h2>
      <p className="mx-auto mb-6 max-w-sm text-label text-content-muted">{t('empty.body')}</p>
      <Button onClick={onCreate}>{t('empty.cta')}</Button>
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
      setErrorMessage((err as Error).message || t('wizard.createFailed'));
      setStep('error');
    }
  };

  const openCampaign = () => {
    if (createdCampaign) navigate(`/campaigns/${createdCampaign.id}`);
  };

  return (
    <div className="mb-6 space-y-4 rounded-panel border border-brand-border bg-surface-card/60 p-5 sm:p-6" aria-live="polite">
      {step === 'inputs' && (
        <>
          <div>
            <h2 className="text-body font-semibold text-content-primary">{t('wizard.step1Title')}</h2>
            <p className="mt-1 text-label text-content-muted">{t('wizard.step1Subtitle')}</p>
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

          <label className="flex cursor-pointer select-none items-center gap-2.5 text-label text-content-secondary">
            <input
              type="checkbox"
              checked={skipResearch}
              onChange={(e) => setSkipResearch(e.target.checked)}
              className="size-4 rounded-sm accent-brand-600"
            />
            {t('wizard.step2Skip')}
          </label>

          <div className="flex gap-2 pt-1">
            <Button onClick={runCreate} disabled={!canContinue}>
              {t('wizard.continue')}
            </Button>
            <Button variant="quiet" onClick={onClose}>
              {t('cancel')}
            </Button>
          </div>
        </>
      )}

      {step === 'creating' && (
        <div className="py-6 text-center space-y-3">
          <Spinner size="lg" className="mx-auto" />
          <h2 className="text-body font-semibold text-content-primary">{t('wizard.step2Title')}</h2>
          <p className="text-label text-content-muted">
            {t('wizard.step2Subtitle', { company: targetCompany })}
          </p>
        </div>
      )}

      {step === 'done' && createdCampaign && (
        <div className="py-4 text-center space-y-3">
          <h2 className="text-body font-semibold text-content-primary">{createdCampaign.name}</h2>
          <p className="text-label text-content-muted">{t('wizard.step3Subtitle')}</p>
          {/* Was "Create campaign →" — on the screen that appears after the campaign was already
              created, which read as a second step still to do. */}
          <Button onClick={openCampaign}>{t('wizard.openCampaign')}</Button>
        </div>
      )}

      {step === 'error' && (
        <div className="py-4 space-y-3">
          <p role="alert" className="rounded-card border border-danger-border bg-danger-surface px-3 py-2 text-label text-danger-on">{errorMessage}</p>
          <div className="flex gap-2">
            <Button onClick={runCreate}>{t('wizard.step2Retry')}</Button>
            <Button variant="quiet" onClick={onClose}>
              {t('cancel')}
            </Button>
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
  // background at all. The label now names the control it sits above; it did not, so every wizard
  // field was announced without a name.
  const id = useId();
  const sharedClass = `w-full ${inputClass}`;
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-label font-medium text-content-secondary">{label}</label>
      {multiline ? (
        <textarea
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          rows={3}
          className={`${sharedClass} resize-y`}
        />
      ) : (
        <input
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className={sharedClass}
        />
      )}
    </div>
  );
}
