import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { agentApi, apolloApi, campaignApi, mailboxApi, GatewayError } from '../../api/gateway';
import type { AgentConfig, AgentStep, AgentStepInput, AgentStepType, MailboxInput } from '../../api/gateway';
import { qk } from '../../api/queryKeys';
import { Card, Spinner, Badge, TextInput, Select, EmptyState, FormError } from '../../components/ui';
import { ApolloImportPanel } from '../campaigns/components/ApolloImportPanel';

const SEGMENT_KEYS = [
  'website_visitors', 'inbound_leads', 'abandoned_trials', 'event_leads',
  'former_customers_job_change', 'current_customers_expansion', 'never_followed_up',
  'sponsors', 'previous_attendees',
] as const;

const STEP_TYPES: AgentStepType[] = ['research', 'email', 'call', 'wait', 'branch'];

const WIZARD_STEPS = ['identity', 'audience', 'boundaries', 'sequence', 'launch'] as const;
type WizardStep = (typeof WIZARD_STEPS)[number];

const btn = 'px-3 py-1.5 rounded-lg text-sm font-medium transition disabled:opacity-40 disabled:cursor-not-allowed';
const btnPrimary = `${btn} bg-brand-600 text-white hover:bg-brand-500`;
const btnGhost = `${btn} bg-surface-input text-content-secondary hover:text-content-primary border border-brand/15`;

export function AgentCreatorPage() {
  const { t } = useTranslation('agents');
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [step, setStep] = useState<WizardStep>('identity');

  const agent = useQuery({ queryKey: qk.campaign(id), queryFn: () => campaignApi.get(id) });
  const configQ = useQuery({ queryKey: qk.agentConfig(id), queryFn: () => agentApi.getConfig(id) });
  const stepsQ = useQuery({ queryKey: qk.agentSteps(id), queryFn: () => agentApi.getSteps(id) });
  const gradQ = useQuery({ queryKey: qk.agentGraduation(id), queryFn: () => agentApi.graduation(id) });
  const approvalsQ = useQuery({ queryKey: qk.agentApprovals(id), queryFn: () => agentApi.approvals(id) });
  const activityQ = useQuery({ queryKey: qk.agentActivity(id), queryFn: () => agentApi.activity(id) });

  if (agent.isLoading || configQ.isLoading) {
    return <div className="flex justify-center py-20"><Spinner size="lg" /></div>;
  }
  if (!configQ.data || !agent.data) {
    return <div className="max-w-3xl mx-auto px-4 py-10"><EmptyState message={t('detail.notFound')} /></div>;
  }

  const idx = WIZARD_STEPS.indexOf(step);
  const invalidate = (keys: readonly (readonly unknown[])[]) =>
    keys.forEach((k) => void qc.invalidateQueries({ queryKey: k }));

  return (
    <div className="max-w-3xl mx-auto px-4 py-10 space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <button className="text-xs text-content-muted hover:text-content-primary mb-1" onClick={() => navigate('/agents')}>
            ← {t('detail.back')}
          </button>
          <h1 className="text-2xl font-bold text-content-primary">{agent.data.name}</h1>
        </div>
        <AutonomyBadge mode={configQ.data.sendAutonomy} t={t} />
      </div>

      {/* Stepper */}
      <nav className="flex flex-wrap gap-1.5">
        {WIZARD_STEPS.map((s, i) => (
          <button
            key={s}
            onClick={() => setStep(s)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${s === step ? 'bg-brand-600 text-white' : 'bg-surface-input text-content-secondary hover:text-content-primary border border-brand/15'}`}
          >
            <span className="opacity-60 mr-1">{i + 1}</span>{t(`builder.steps.${s}`)}
          </button>
        ))}
      </nav>

      {step === 'identity' && (
        <IdentitySection id={id} name={agent.data.name} goal={agent.data.goal ?? ''} onSaved={() => invalidate([qk.campaign(id)])} />
      )}
      {step === 'audience' && (
        <>
          <AudienceSection id={id} config={configQ.data} onSaved={() => invalidate([qk.agentConfig(id)])} />
          <Card className="p-5">
            <h2 className="font-semibold text-content-primary mb-3">{t('audience.leadsTitle')}</h2>
            <ApolloImportPanel campaign={agent.data} />
          </Card>
          <EnrollLeadsSection id={id} onEnrolled={() => invalidate([qk.agentActivity(id)])} />
        </>
      )}
      {step === 'boundaries' && (
        <BoundariesSection id={id} config={configQ.data} onSaved={() => invalidate([qk.agentConfig(id), qk.agentGraduation(id)])} />
      )}
      {step === 'sequence' && (
        <StepsSection id={id} steps={stepsQ.data ?? []} loading={stepsQ.isLoading} onSaved={() => invalidate([qk.agentSteps(id)])} />
      )}
      {step === 'launch' && (
        <>
          <MailboxSection />
          <AutonomySection id={id} config={configQ.data} graduation={gradQ.data} onChanged={() => invalidate([qk.agentConfig(id), qk.agentGraduation(id), qk.agentApprovals(id), qk.agentActivity(id)])} />
          <ApprovalsSection id={id} approvals={approvalsQ.data ?? []} onChanged={() => invalidate([qk.agentApprovals(id), qk.agentActivity(id)])} />
          <ActivitySection activity={activityQ.data ?? []} />
        </>
      )}

      {/* Prev / next */}
      <div className="flex justify-between pt-2">
        <button className={btnGhost} disabled={idx === 0} onClick={() => setStep(WIZARD_STEPS[idx - 1])}>← {t('builder.back')}</button>
        <span className="text-xs text-content-muted self-center">{t('builder.stepOf', { n: idx + 1, total: WIZARD_STEPS.length })}</span>
        <button className={btnGhost} disabled={idx === WIZARD_STEPS.length - 1} onClick={() => setStep(WIZARD_STEPS[idx + 1])}>{t('builder.next')} →</button>
      </div>
    </div>
  );
}

function AutonomyBadge({ mode, t }: { mode: string; t: (k: string) => string }) {
  return <Badge>{mode === 'auto' ? t('autonomy.auto') : t('autonomy.approvalRequired')}</Badge>;
}

// ── Step 1: Identity & Goals ────────────────────────────────────────────────
function IdentitySection({ id, name, goal, onSaved }: { id: string; name: string; goal: string; onSaved: () => void }) {
  const { t } = useTranslation('agents');
  const navigate = useNavigate();
  const [draft, setDraft] = useState(goal);
  useEffect(() => setDraft(goal), [goal]);

  const save = useMutation({ mutationFn: () => campaignApi.update(id, { goal: draft }), onSuccess: onSaved });

  return (
    <Card className="p-5 space-y-4">
      <h2 className="font-semibold text-content-primary">{t('identity.title')}</h2>
      <div>
        <p className="text-sm font-medium text-content-secondary mb-1">{t('identity.nameLabel')}</p>
        <p className="text-content-primary">{name}</p>
      </div>
      <div>
        <p className="text-sm font-medium text-content-secondary mb-1">{t('identity.goalLabel')}</p>
        <textarea
          className="w-full rounded-lg bg-surface-input border border-brand/15 p-2 text-sm text-content-primary"
          rows={3}
          value={draft}
          placeholder={t('identity.goalPlaceholder')}
          onChange={(e) => setDraft(e.target.value)}
        />
      </div>
      <div className="rounded-lg bg-surface-input border border-brand/15 p-3 flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-content-primary">{t('identity.workWithAi')}</p>
          <p className="text-xs text-content-muted">{t('identity.workWithAiHint')}</p>
        </div>
        <button className={btnGhost} onClick={() => navigate(`/campaigns/${id}/chat`)}>{t('identity.workWithAiCta')} →</button>
      </div>
      {save.isError && <FormError message={(save.error as Error).message} />}
      <div className="flex justify-end">
        <button className={btnPrimary} disabled={save.isPending} onClick={() => save.mutate()}>
          {save.isPending ? t('common.saving') : t('identity.saveGoal')}
        </button>
      </div>
    </Card>
  );
}

// ── Step 2: Audience (segment) ──────────────────────────────────────────────
function AudienceSection({ id, config, onSaved }: { id: string; config: AgentConfig; onSaved: () => void }) {
  const { t } = useTranslation('agents');
  const [segmentType, setSegmentType] = useState(config.segmentType ?? '');
  const [segmentSize, setSegmentSize] = useState<number | ''>(config.segmentSize ?? '');

  const save = useMutation({
    mutationFn: () => agentApi.updateConfig(id, { segmentType: segmentType || null, segmentSize: segmentSize === '' ? null : Number(segmentSize) }),
    onSuccess: onSaved,
  });

  return (
    <Card className="p-5 space-y-4">
      <div>
        <h2 className="font-semibold text-content-primary">{t('audience.title')}</h2>
        <p className="text-sm text-content-muted">{t('audience.subtitle')}</p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Select label={t('config.segment')} value={segmentType} onChange={(e) => setSegmentType(e.target.value)}>
          <option value="">{t('config.segmentNone')}</option>
          {SEGMENT_KEYS.map((k) => <option key={k} value={k}>{t(`segments.${k}`)}</option>)}
        </Select>
        <TextInput label={t('config.segmentSize')} type="number" min={100} max={500} value={segmentSize} onChange={(e) => setSegmentSize(e.target.value === '' ? '' : Number(e.target.value))} />
      </div>
      {save.isError && <FormError message={(save.error as Error).message} />}
      <div className="flex justify-end">
        <button className={btnPrimary} disabled={save.isPending} onClick={() => save.mutate()}>
          {save.isPending ? t('common.saving') : t('audience.save')}
        </button>
      </div>
    </Card>
  );
}

// ── Step 2b: enroll imported leads into the sequence (wires startLead) ──────
type EnrollResult = 'enrolled' | 'locked' | 'error';

function EnrollLeadsSection({ id, onEnrolled }: { id: string; onEnrolled: () => void }) {
  const { t } = useTranslation('agents');
  const [results, setResults] = useState<Record<string, EnrollResult>>({});

  const leadsQ = useQuery({ queryKey: ['campaign-leads', id], queryFn: () => apolloApi.listLeads(id) });
  const leads = leadsQ.data?.data ?? [];

  const enroll = useMutation({
    mutationFn: (leadId: string) => agentApi.startLead(id, leadId),
    onSuccess: (_res, leadId) => {
      setResults((r) => ({ ...r, [leadId]: 'enrolled' }));
      onEnrolled();
    },
    onError: (err, leadId) => {
      // 409 LEAD_LOCKED = the cross-agent collision guardrail (active elsewhere / cooldown).
      const locked = err instanceof GatewayError && err.code === 'LEAD_LOCKED';
      setResults((r) => ({ ...r, [leadId]: locked ? 'locked' : 'error' }));
    },
  });

  return (
    <Card className="p-5 space-y-3">
      <div>
        <h2 className="font-semibold text-content-primary">{t('enroll.title')}</h2>
        <p className="text-sm text-content-muted">{t('enroll.subtitle')}</p>
      </div>
      {leads.length === 0 ? (
        <p className="text-xs text-content-muted">{t('enroll.empty')}</p>
      ) : (
        <ul className="space-y-1.5">
          {leads.map((lead) => {
            const r = results[lead.id];
            return (
              <li key={lead.id} className="flex items-center gap-2 p-2 rounded-lg bg-surface-input border border-brand/15">
                <div className="min-w-0">
                  <p className="text-sm text-content-primary truncate">{lead.fullName ?? '—'}</p>
                  <p className="text-xs text-content-muted truncate">{[lead.title, lead.company].filter(Boolean).join(' · ')}</p>
                </div>
                <div className="ml-auto">
                  {r === 'enrolled' ? (
                    <span className="text-xs text-green-400">{t('enroll.enrolled')}</span>
                  ) : r === 'locked' ? (
                    <span className="text-xs text-amber-400">{t('enroll.locked')}</span>
                  ) : r === 'error' ? (
                    <span className="text-xs text-red-400">{t('enroll.error')}</span>
                  ) : (
                    <button className={btnGhost} disabled={enroll.isPending} onClick={() => enroll.mutate(lead.id)}>{t('enroll.add')}</button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

// ── Step 3: Boundaries (canDo / cannotDo / graduation) ──────────────────────
function BoundariesSection({ id, config, onSaved }: { id: string; config: AgentConfig; onSaved: () => void }) {
  const { t } = useTranslation('agents');
  const [cannotDo, setCannotDo] = useState<string[]>(config.cannotDo.map((r) => r.topic));
  const [canDo, setCanDo] = useState<string[]>(config.canDo.map((r) => r.topic));
  const [minSendCount, setMinSendCount] = useState<number | ''>(config.graduationCriteria.minSendCount ?? '');
  const [minRate, setMinRate] = useState<number | ''>(config.graduationCriteria.minPositiveReplyRate ?? '');
  const [minDays, setMinDays] = useState<number | ''>(config.graduationCriteria.minDaysActive ?? '');

  const save = useMutation({
    mutationFn: () =>
      agentApi.updateConfig(id, {
        cannotDo: cannotDo.map((topic) => ({ topic })),
        canDo: canDo.map((topic) => ({ topic })),
        graduationCriteria: {
          ...(minSendCount !== '' ? { minSendCount: Number(minSendCount) } : {}),
          ...(minRate !== '' ? { minPositiveReplyRate: Number(minRate) } : {}),
          ...(minDays !== '' ? { minDaysActive: Number(minDays) } : {}),
        },
      }),
    onSuccess: onSaved,
  });

  return (
    <Card className="p-5 space-y-4">
      <h2 className="font-semibold text-content-primary">{t('config.title')}</h2>
      <TopicEditor label={t('config.cannotDo')} hint={t('config.cannotDoHint')} topics={cannotDo} onChange={setCannotDo} />
      <TopicEditor label={t('config.canDo')} hint={t('config.canDoHint')} topics={canDo} onChange={setCanDo} />
      <div>
        <p className="text-sm font-medium text-content-secondary mb-2">{t('config.graduation')}</p>
        <div className="grid grid-cols-3 gap-2">
          <TextInput label={t('config.minSends')} type="number" min={0} value={minSendCount} onChange={(e) => setMinSendCount(e.target.value === '' ? '' : Number(e.target.value))} />
          <TextInput label={t('config.minReplyRate')} type="number" step="0.01" min={0} max={1} value={minRate} onChange={(e) => setMinRate(e.target.value === '' ? '' : Number(e.target.value))} />
          <TextInput label={t('config.minDays')} type="number" min={0} value={minDays} onChange={(e) => setMinDays(e.target.value === '' ? '' : Number(e.target.value))} />
        </div>
      </div>
      {save.isError && <FormError message={(save.error as Error).message} />}
      <div className="flex justify-end">
        <button className={btnPrimary} disabled={save.isPending} onClick={() => save.mutate()}>
          {save.isPending ? t('common.saving') : t('config.save')}
        </button>
      </div>
    </Card>
  );
}

function TopicEditor({ label, hint, topics, onChange }: { label: string; hint: string; topics: string[]; onChange: (t: string[]) => void }) {
  const { t } = useTranslation('agents');
  const [draft, setDraft] = useState('');
  const add = () => {
    const v = draft.trim().toLowerCase().replace(/\s+/g, '_');
    if (v && !topics.includes(v)) onChange([...topics, v]);
    setDraft('');
  };
  return (
    <div>
      <p className="text-sm font-medium text-content-secondary">{label}</p>
      <p className="text-xs text-content-muted mb-2">{hint}</p>
      <div className="flex flex-wrap gap-2 mb-2">
        {topics.map((topic) => (
          <span key={topic} className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs bg-surface-input border border-brand/15">
            {topic}
            <button className="text-content-muted hover:text-red-400" onClick={() => onChange(topics.filter((x) => x !== topic))}>×</button>
          </span>
        ))}
        {topics.length === 0 && <span className="text-xs text-content-muted">{t('config.noTopics')}</span>}
      </div>
      <div className="flex gap-2">
        <TextInput value={draft} placeholder={t('config.topicPlaceholder')} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
        <button className={btnGhost} onClick={add}>{t('common.add')}</button>
      </div>
    </div>
  );
}

// ── Branch condition editor (maps a branch step to targets per signal) ──────
const SIGNALS = ['opened', 'clicked', 'replied', 'no_response', 'unsubscribed'] as const;

interface BranchCondition { signal: string; targetStepOrder: number }

// Branch targets are stored as targetStepOrder = (1-based position) * 10, which
// matches how StepsSection renumbers steps on save. 0 = end the sequence.
function BranchEditor({ row, stepLabels, onChange }: {
  row: AgentStepInput;
  stepLabels: string[];
  onChange: (patch: Record<string, unknown>) => void;
}) {
  const { t } = useTranslation('agents');
  const conditions = (row.config?.conditions as BranchCondition[] | undefined) ?? [];
  const defaultTarget = (row.config?.defaultTargetStepOrder as number | undefined) ?? 0;

  const setConditions = (next: BranchCondition[]) => onChange({ conditions: next });
  const addCondition = () => setConditions([...conditions, { signal: 'replied', targetStepOrder: 0 }]);
  const updateCondition = (idx: number, patch: Partial<BranchCondition>) =>
    setConditions(conditions.map((c, i) => (i === idx ? { ...c, ...patch } : c)));
  const removeCondition = (idx: number) => setConditions(conditions.filter((_, i) => i !== idx));

  const TargetSelect = ({ value, onChange: onSel }: { value: number; onChange: (v: number) => void }) => (
    <Select className="!w-40" value={String(value)} onChange={(e) => onSel(Number(e.target.value))}>
      <option value="0">{t('steps.branch.end')}</option>
      {stepLabels.map((label, i) => (
        <option key={i} value={(i + 1) * 10}>{label}</option>
      ))}
    </Select>
  );

  return (
    <div className="border-t border-brand/15 p-3 space-y-2">
      <p className="text-xs font-medium text-content-secondary">{t('steps.branch.title')}</p>
      {conditions.map((c, idx) => (
        <div key={idx} className="flex items-center gap-2 flex-wrap">
          <span className="text-xs text-content-muted">{t('steps.branch.if')}</span>
          <Select className="!w-40" value={c.signal} onChange={(e) => updateCondition(idx, { signal: e.target.value })}>
            {SIGNALS.map((s) => <option key={s} value={s}>{t(`steps.branch.signal.${s}`)}</option>)}
          </Select>
          <span className="text-xs text-content-muted">{t('steps.branch.goTo')}</span>
          <TargetSelect value={c.targetStepOrder} onChange={(v) => updateCondition(idx, { targetStepOrder: v })} />
          <button className={btnGhost} onClick={() => removeCondition(idx)}>×</button>
        </div>
      ))}
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-xs text-content-muted">{t('steps.branch.default')}</span>
        <TargetSelect value={defaultTarget} onChange={(v) => onChange({ defaultTargetStepOrder: v })} />
      </div>
      <button className={btnGhost} onClick={addCondition}>+ {t('steps.branch.addCondition')}</button>
    </div>
  );
}

// ── Step 4: Sequence builder ────────────────────────────────────────────────
function StepsSection({ id, steps, loading, onSaved }: { id: string; steps: AgentStep[]; loading: boolean; onSaved: () => void }) {
  const { t } = useTranslation('agents');
  const navigate = useNavigate();
  const [rows, setRows] = useState<AgentStepInput[]>([]);

  useEffect(() => {
    setRows(steps.map((s) => ({ stepOrder: s.stepOrder, stepType: s.stepType, config: s.config })));
  }, [steps]);

  const save = useMutation({
    mutationFn: () => agentApi.putSteps(id, rows.map((r, i) => ({ ...r, stepOrder: (i + 1) * 10 }))),
    onSuccess: onSaved,
  });

  const addRow = (stepType: AgentStepType) => setRows([...rows, { stepOrder: (rows.length + 1) * 10, stepType, config: {} }]);
  const removeRow = (i: number) => setRows(rows.filter((_, idx) => idx !== i));
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= rows.length) return;
    const copy = [...rows];
    [copy[i], copy[j]] = [copy[j], copy[i]];
    setRows(copy);
  };
  const setConfig = (i: number, key: string, value: number) => {
    const copy = [...rows];
    copy[i] = { ...copy[i], config: { ...copy[i].config, [key]: value } };
    setRows(copy);
  };
  // Merge a partial object into a step's config (used by the branch editor).
  const patchConfig = (i: number, patch: Record<string, unknown>) => {
    const copy = [...rows];
    copy[i] = { ...copy[i], config: { ...copy[i].config, ...patch } };
    setRows(copy);
  };

  // Labels for the branch target dropdowns: 1-based position + step type.
  const stepLabels = rows.map((r, i) => `${i + 1}. ${t(`steps.type.${r.stepType}`)}`);

  if (loading) return <Card className="p-5"><Spinner /></Card>;

  return (
    <Card className="p-5 space-y-3">
      <h2 className="font-semibold text-content-primary">{t('steps.title')}</h2>
      <p className="text-xs text-content-muted">{t('steps.hint')}</p>
      {rows.length === 0 && <p className="text-xs text-content-muted">{t('steps.empty')}</p>}
      <ol className="space-y-2">
        {rows.map((r, i) => (
          <li key={i} className="rounded-lg bg-surface-input border border-brand/15">
            <div className="flex items-center gap-2 p-2">
              <span className="text-xs font-semibold text-content-muted w-5 text-center">{i + 1}</span>
              <Badge>{t(`steps.type.${r.stepType}`)}</Badge>
              {r.stepType === 'email' && (
                <TextInput type="number" min={1} max={5} className="!w-20" value={(r.config?.emailNumber as number) ?? 1} onChange={(e) => setConfig(i, 'emailNumber', Number(e.target.value))} placeholder="#" />
              )}
              {r.stepType === 'wait' && (
                <TextInput type="number" min={0} className="!w-24" value={(r.config?.delayDays as number) ?? 0} onChange={(e) => setConfig(i, 'delayDays', Number(e.target.value))} placeholder={t('steps.days')} />
              )}
              {r.stepType === 'call' && (
              <>
                <span className="text-xs text-content-muted">{t('steps.humanRequired')}</span>
                <button
                  className={`${btnGhost} !py-1`}
                  onClick={() => navigate(`/teleprompter?agentId=${id}`)}
                  title={t('steps.openTeleprompterHint')}
                >
                  {t('steps.openTeleprompter')}
                </button>
              </>
            )}
              <div className="ml-auto flex items-center gap-1">
                <button className={btnGhost} onClick={() => move(i, -1)} disabled={i === 0}>↑</button>
                <button className={btnGhost} onClick={() => move(i, 1)} disabled={i === rows.length - 1}>↓</button>
                <button className={btnGhost} onClick={() => removeRow(i)}>×</button>
              </div>
            </div>
            {r.stepType === 'branch' && (
              <BranchEditor row={r} stepLabels={stepLabels} onChange={(patch) => patchConfig(i, patch)} />
            )}
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-2">
        {STEP_TYPES.map((st) => (
          <button key={st} className={btnGhost} onClick={() => addRow(st)}>+ {t(`steps.type.${st}`)}</button>
        ))}
      </div>
      {save.isError && <FormError message={(save.error as Error).message} />}
      <div className="flex justify-end">
        <button className={btnPrimary} disabled={save.isPending} onClick={() => save.mutate()}>
          {save.isPending ? t('common.saving') : t('steps.save')}
        </button>
      </div>
    </Card>
  );
}

// ── Step 5: sending mailbox (per-user SMTP/IMAP connect) ────────────────────
const EMPTY_MAILBOX: MailboxInput = {
  fromEmail: '', fromName: '', smtpHost: 'smtp.zoho.com', smtpPort: 465, smtpSecure: true,
  imapHost: 'imap.zoho.com', imapPort: 993, password: '',
};

function MailboxSection() {
  const { t } = useTranslation('agents');
  const qc = useQueryClient();
  const statusQ = useQuery({ queryKey: qk.mailbox, queryFn: () => mailboxApi.status() });
  const [form, setForm] = useState<MailboxInput>(EMPTY_MAILBOX);
  const [open, setOpen] = useState(false);

  const test = useMutation({ mutationFn: () => mailboxApi.test(form) });
  const save = useMutation({
    mutationFn: () => mailboxApi.save(form),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: qk.mailbox }); setOpen(false); },
  });

  const connected = statusQ.data?.connected;

  return (
    <Card className="p-5 space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold text-content-primary">{t('mailbox.title')}</h2>
          <p className="text-sm text-content-muted">{t('mailbox.subtitle')}</p>
        </div>
        {connected ? <Badge>{statusQ.data?.fromEmail}</Badge> : <Badge>{t('mailbox.notConnected')}</Badge>}
      </div>

      {!open ? (
        <button className={btnGhost} onClick={() => setOpen(true)}>{connected ? t('mailbox.reconnect') : t('mailbox.connect')}</button>
      ) : (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <TextInput label={t('mailbox.fromEmail')} value={form.fromEmail} onChange={(e) => setForm({ ...form, fromEmail: e.target.value })} />
            <TextInput label={t('mailbox.fromName')} value={form.fromName ?? ''} onChange={(e) => setForm({ ...form, fromName: e.target.value })} />
            <TextInput label={t('mailbox.smtpHost')} value={form.smtpHost} onChange={(e) => setForm({ ...form, smtpHost: e.target.value })} />
            <TextInput label={t('mailbox.imapHost')} value={form.imapHost} onChange={(e) => setForm({ ...form, imapHost: e.target.value })} />
            <TextInput label={t('mailbox.password')} type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          </div>
          <p className="text-xs text-content-muted">{t('mailbox.appPasswordHint')}</p>
          {test.data && (
            <p className={`text-xs ${test.data.smtp && test.data.imap ? 'text-green-400' : 'text-amber-400'}`}>
              SMTP {test.data.smtp ? '✓' : '✕'} · IMAP {test.data.imap ? '✓' : '✕'}{test.data.error ? ` — ${test.data.error}` : ''}
            </p>
          )}
          {save.isError && <FormError message={(save.error as Error).message} />}
          <div className="flex gap-2 justify-end">
            <button className={btnGhost} disabled={test.isPending} onClick={() => test.mutate()}>{test.isPending ? t('mailbox.testing') : t('mailbox.test')}</button>
            <button className={btnPrimary} disabled={save.isPending} onClick={() => save.mutate()}>{save.isPending ? t('common.saving') : t('mailbox.save')}</button>
          </div>
        </div>
      )}
    </Card>
  );
}

// ── Step 5: Launch & Monitor ────────────────────────────────────────────────
function AutonomySection({ id, config, graduation, onChanged }: {
  id: string;
  config: AgentConfig;
  graduation: import('../../api/gateway').GraduationStatus | undefined;
  onChanged: () => void;
}) {
  const { t } = useTranslation('agents');
  const setAuto = useMutation({ mutationFn: (mode: 'auto' | 'approval_required') => agentApi.setAutonomy(id, mode), onSuccess: onChanged });
  const run = useMutation({ mutationFn: () => agentApi.run(id), onSuccess: onChanged });

  const eligible = graduation?.eligible ?? false;
  const isAuto = config.sendAutonomy === 'auto';

  return (
    <Card className="p-5 space-y-3">
      <h2 className="font-semibold text-content-primary">{t('autonomy.title')}</h2>
      <p className="text-sm text-content-muted">{t('autonomy.description')}</p>

      {graduation && graduation.checks.length > 0 && (
        <ul className="text-xs space-y-1">
          {graduation.checks.map((c) => (
            <li key={c.criterion} className={c.met ? 'text-green-400' : 'text-content-muted'}>
              {c.met ? '✓' : '○'} {t(`autonomy.criterion.${c.criterion}`)}: {c.actual} / {c.required}
            </li>
          ))}
        </ul>
      )}
      {graduation && graduation.checks.length === 0 && <p className="text-xs text-content-muted">{t('autonomy.noCriteria')}</p>}
      {setAuto.isError && <FormError message={(setAuto.error as Error).message} />}

      <div className="flex flex-wrap gap-2">
        {!isAuto ? (
          <button className={btnPrimary} disabled={!eligible || setAuto.isPending} onClick={() => setAuto.mutate('auto')} title={!eligible ? t('autonomy.notEligible') : undefined}>
            {t('autonomy.graduate')}
          </button>
        ) : (
          <button className={btnGhost} disabled={setAuto.isPending} onClick={() => setAuto.mutate('approval_required')}>
            {t('autonomy.revert')}
          </button>
        )}
        <button className={btnGhost} disabled={run.isPending} onClick={() => run.mutate()}>
          {run.isPending ? t('autonomy.running') : t('autonomy.runOnce')}
        </button>
        {run.isSuccess && <span className="text-xs text-content-muted self-center">{t('autonomy.ran', { count: run.data?.executed ?? 0 })}</span>}
      </div>
    </Card>
  );
}

function ApprovalsSection({ id, approvals, onChanged }: {
  id: string;
  approvals: import('../../api/gateway').AgentApproval[];
  onChanged: () => void;
}) {
  const { t } = useTranslation('agents');
  const approve = useMutation({ mutationFn: (mid: string) => agentApi.approve(id, mid), onSuccess: onChanged });
  const reject = useMutation({ mutationFn: (mid: string) => agentApi.reject(id, mid), onSuccess: onChanged });

  return (
    <Card className="p-5 space-y-3">
      <h2 className="font-semibold text-content-primary">{t('approvals.title')}</h2>
      {approvals.length === 0 ? (
        <p className="text-xs text-content-muted">{t('approvals.empty')}</p>
      ) : (
        approvals.map((m) => (
          <div key={m.id} className="p-3 rounded-lg bg-surface-input border border-brand/15 space-y-2">
            {m.reviewReason && <Badge>{m.reviewReason}</Badge>}
            {m.subject && <p className="text-sm font-medium text-content-primary">{m.subject}</p>}
            <p className="text-xs text-content-secondary whitespace-pre-wrap line-clamp-4">{m.body}</p>
            <div className="flex gap-2">
              <button className={btnPrimary} disabled={approve.isPending} onClick={() => approve.mutate(m.id)}>{t('approvals.approve')}</button>
              <button className={btnGhost} disabled={reject.isPending} onClick={() => reject.mutate(m.id)}>{t('approvals.reject')}</button>
            </div>
          </div>
        ))
      )}
    </Card>
  );
}

function ActivitySection({ activity }: { activity: import('../../api/gateway').AgentActivity[] }) {
  const { t } = useTranslation('agents');
  return (
    <Card className="p-5 space-y-2">
      <h2 className="font-semibold text-content-primary">{t('activity.title')}</h2>
      {activity.length === 0 ? (
        <p className="text-xs text-content-muted">{t('activity.empty')}</p>
      ) : (
        <ul className="space-y-1">
          {activity.slice(0, 30).map((a) => (
            <li key={a.id} className="text-xs text-content-secondary flex gap-2">
              <span className="text-content-muted">{new Date(a.createdAt).toLocaleString()}</span>
              <span className="font-medium">{a.activityType}</span>
              {a.leadKey && <span className="text-content-muted truncate">{a.leadKey}</span>}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
