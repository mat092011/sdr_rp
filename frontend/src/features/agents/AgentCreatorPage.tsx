import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { agentApi, campaignApi } from '../../api/gateway';
import type { AgentConfig, AgentStep, AgentStepInput, AgentStepType } from '../../api/gateway';
import { qk } from '../../api/queryKeys';
import { Card, Spinner, Badge, TextInput, Select, EmptyState, FormError } from '../../components/ui';

// Fixed, signal-based segment keys (seeded in migration 0044). Surfaced
// client-side; labels come from the agents i18n namespace.
const SEGMENT_KEYS = [
  'website_visitors', 'inbound_leads', 'abandoned_trials', 'event_leads',
  'former_customers_job_change', 'current_customers_expansion', 'never_followed_up',
  'sponsors', 'previous_attendees',
] as const;

const STEP_TYPES: AgentStepType[] = ['research', 'email', 'call', 'wait', 'branch'];

const btn = 'px-3 py-1.5 rounded-lg text-sm font-medium transition disabled:opacity-40 disabled:cursor-not-allowed';
const btnPrimary = `${btn} bg-brand-600 text-white hover:bg-brand-500`;
const btnGhost = `${btn} bg-surface-raised text-content-secondary hover:text-content-primary ring-1 ring-white/10`;

export function AgentCreatorPage() {
  const { t } = useTranslation('agents');
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const agent = useQuery({ queryKey: qk.campaign(id), queryFn: () => campaignApi.get(id) });
  const configQ = useQuery({ queryKey: qk.agentConfig(id), queryFn: () => agentApi.getConfig(id) });
  const stepsQ = useQuery({ queryKey: qk.agentSteps(id), queryFn: () => agentApi.getSteps(id) });
  const gradQ = useQuery({ queryKey: qk.agentGraduation(id), queryFn: () => agentApi.graduation(id) });
  const approvalsQ = useQuery({ queryKey: qk.agentApprovals(id), queryFn: () => agentApi.approvals(id) });
  const activityQ = useQuery({ queryKey: qk.agentActivity(id), queryFn: () => agentApi.activity(id) });

  if (agent.isLoading || configQ.isLoading) {
    return <div className="flex justify-center py-20"><Spinner size="lg" /></div>;
  }
  if (!configQ.data) {
    return <div className="max-w-3xl mx-auto px-4 py-10"><EmptyState message={t('detail.notFound')} /></div>;
  }

  return (
    <div className="max-w-3xl mx-auto px-4 py-10 space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <button className="text-xs text-content-muted hover:text-content-primary mb-1" onClick={() => navigate('/agents')}>
            ← {t('detail.back')}
          </button>
          <h1 className="text-2xl font-bold text-content-primary">{agent.data?.name ?? t('detail.title')}</h1>
        </div>
        <AutonomyBadge mode={configQ.data.sendAutonomy} t={t} />
      </div>

      <ConfigSection id={id} config={configQ.data} onSaved={() => void qc.invalidateQueries({ queryKey: qk.agentConfig(id) })} />
      <StepsSection id={id} steps={stepsQ.data ?? []} loading={stepsQ.isLoading} onSaved={() => void qc.invalidateQueries({ queryKey: qk.agentSteps(id) })} />
      <AutonomySection id={id} config={configQ.data} graduation={gradQ.data} onChanged={() => {
        void qc.invalidateQueries({ queryKey: qk.agentConfig(id) });
        void qc.invalidateQueries({ queryKey: qk.agentGraduation(id) });
      }} />
      <ApprovalsSection id={id} approvals={approvalsQ.data ?? []} onChanged={() => {
        void qc.invalidateQueries({ queryKey: qk.agentApprovals(id) });
        void qc.invalidateQueries({ queryKey: qk.agentActivity(id) });
      }} />
      <ActivitySection activity={activityQ.data ?? []} />
    </div>
  );
}

function AutonomyBadge({ mode, t }: { mode: string; t: (k: string) => string }) {
  return <Badge>{mode === 'auto' ? t('autonomy.auto') : t('autonomy.approvalRequired')}</Badge>;
}

// ── Config: canDo / cannotDo / graduation criteria / segment ────────────────
function ConfigSection({ id, config, onSaved }: { id: string; config: AgentConfig; onSaved: () => void }) {
  const { t } = useTranslation('agents');
  const [cannotDo, setCannotDo] = useState<string[]>(config.cannotDo.map((r) => r.topic));
  const [canDo, setCanDo] = useState<string[]>(config.canDo.map((r) => r.topic));
  const [minSendCount, setMinSendCount] = useState(config.graduationCriteria.minSendCount ?? '');
  const [minRate, setMinRate] = useState(config.graduationCriteria.minPositiveReplyRate ?? '');
  const [minDays, setMinDays] = useState(config.graduationCriteria.minDaysActive ?? '');
  const [segmentType, setSegmentType] = useState(config.segmentType ?? '');
  const [segmentSize, setSegmentSize] = useState<number | ''>(config.segmentSize ?? '');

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
        segmentType: segmentType || null,
        segmentSize: segmentSize === '' ? null : Number(segmentSize),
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
          <span key={topic} className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs bg-surface-raised ring-1 ring-white/10">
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

// ── Steps builder (ordered list; visual drag-and-drop is a follow-up) ────────
function StepsSection({ id, steps, loading, onSaved }: { id: string; steps: AgentStep[]; loading: boolean; onSaved: () => void }) {
  const { t } = useTranslation('agents');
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

  if (loading) return <Card className="p-5"><Spinner /></Card>;

  return (
    <Card className="p-5 space-y-3">
      <h2 className="font-semibold text-content-primary">{t('steps.title')}</h2>
      {rows.length === 0 && <p className="text-xs text-content-muted">{t('steps.empty')}</p>}
      <ol className="space-y-2">
        {rows.map((r, i) => (
          <li key={i} className="flex items-center gap-2 p-2 rounded-lg bg-surface-raised ring-1 ring-white/10">
            <span className="text-xs text-content-muted w-5 text-center">{i + 1}</span>
            <Badge>{t(`steps.type.${r.stepType}`)}</Badge>
            {r.stepType === 'email' && (
              <TextInput type="number" min={1} max={5} className="!w-20" value={(r.config?.emailNumber as number) ?? 1} onChange={(e) => setConfig(i, 'emailNumber', Number(e.target.value))} placeholder="#" />
            )}
            {r.stepType === 'wait' && (
              <TextInput type="number" min={0} className="!w-24" value={(r.config?.delayDays as number) ?? 0} onChange={(e) => setConfig(i, 'delayDays', Number(e.target.value))} placeholder={t('steps.days')} />
            )}
            {r.stepType === 'call' && <span className="text-xs text-content-muted">{t('steps.humanRequired')}</span>}
            <div className="ml-auto flex items-center gap-1">
              <button className={btnGhost} onClick={() => move(i, -1)} disabled={i === 0}>↑</button>
              <button className={btnGhost} onClick={() => move(i, 1)} disabled={i === rows.length - 1}>↓</button>
              <button className={btnGhost} onClick={() => removeRow(i)}>×</button>
            </div>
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

// ── Autonomy + graduation + manual run ──────────────────────────────────────
function AutonomySection({ id, config, graduation, onChanged }: {
  id: string;
  config: AgentConfig;
  graduation: import('../../api/gateway').GraduationStatus | undefined;
  onChanged: () => void;
}) {
  const { t } = useTranslation('agents');
  const qc = useQueryClient();
  const setAuto = useMutation({ mutationFn: (mode: 'auto' | 'approval_required') => agentApi.setAutonomy(id, mode), onSuccess: onChanged });
  const run = useMutation({
    mutationFn: () => agentApi.run(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.agentApprovals(id) });
      void qc.invalidateQueries({ queryKey: qk.agentActivity(id) });
    },
  });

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

// ── Approval inbox ──────────────────────────────────────────────────────────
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
          <div key={m.id} className="p-3 rounded-lg bg-surface-raised ring-1 ring-white/10 space-y-2">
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

// ── Activity feed ───────────────────────────────────────────────────────────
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
