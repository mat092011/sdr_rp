import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { campaignApi } from '../../api/gateway';
import { qk } from '../../api/queryKeys';
import { Card, Spinner, EmptyState, Badge, Modal, TextInput, FormError } from '../../components/ui';

const btnPrimary = 'px-4 py-2 rounded-lg text-sm font-medium bg-brand-600 text-white hover:bg-brand-500 disabled:opacity-40 disabled:cursor-not-allowed';
const btnGhost = 'px-4 py-2 rounded-lg text-sm font-medium bg-surface-input text-content-secondary hover:text-content-primary border border-brand/15';

// An Agent is a Campaign (extended in migration 0044). This lists the tenant's
// campaigns as agents and lets you spin up a new one directly — no separate
// campaign flow first.
export function AgentsListPage() {
  const { t } = useTranslation('agents');
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [creating, setCreating] = useState(false);

  const { data: agents = [], isLoading } = useQuery({
    queryKey: qk.campaigns,
    queryFn: () => campaignApi.list(),
  });

  return (
    <div className="max-w-4xl mx-auto px-4 py-10">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-content-primary">{t('list.title')}</h1>
          <p className="text-sm text-content-muted mt-1">{t('list.subtitle')}</p>
        </div>
        <button className={btnPrimary} onClick={() => setCreating(true)}>
          {t('list.createCta')}
        </button>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-20"><Spinner size="lg" /></div>
      ) : agents.length === 0 ? (
        <EmptyState message={`${t('list.emptyTitle')} — ${t('list.emptyDescription')}`} />
      ) : (
        <div className="grid gap-3">
          {agents.map((a) => (
            <Card
              key={a.id}
              className="p-4 cursor-pointer hover:ring-1 hover:ring-brand-500/40 transition"
              onClick={() => navigate(`/agents/${a.id}`)}
            >
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-content-primary">{a.name}</p>
                  {a.goal && <p className="text-sm text-content-muted line-clamp-1">{a.goal}</p>}
                </div>
                <Badge>{a.status}</Badge>
              </div>
            </Card>
          ))}
        </div>
      )}

      {creating && (
        <CreateAgentModal
          onClose={() => setCreating(false)}
          onCreated={(id) => {
            void qc.invalidateQueries({ queryKey: qk.campaigns });
            navigate(`/agents/${id}`);
          }}
        />
      )}
    </div>
  );
}

function CreateAgentModal({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const { t } = useTranslation('agents');
  const [name, setName] = useState('');
  const [goal, setGoal] = useState('');

  const create = useMutation({
    // goal is required by the API; fall back to the name so a name alone is
    // enough to get started (it's refined in the builder's Identity step).
    mutationFn: () => campaignApi.create({ name: name.trim(), goal: goal.trim() || name.trim() }),
    onSuccess: (campaign) => onCreated(campaign.id),
  });

  const canSubmit = name.trim().length > 0 && !create.isPending;

  return (
    <Modal
      onClose={onClose}
      title={t('list.createModal.title')}
      subtitle={t('list.createModal.subtitle')}
      footer={
        <>
          <button className={btnGhost} onClick={onClose}>{t('list.createModal.cancel')}</button>
          <button className={btnPrimary} disabled={!canSubmit} onClick={() => create.mutate()}>
            {create.isPending ? t('list.createModal.creating') : t('list.createModal.submit')}
          </button>
        </>
      }
    >
      <div className="space-y-3">
        <TextInput
          label={t('list.createModal.nameLabel')}
          value={name}
          placeholder={t('list.createModal.namePlaceholder')}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && canSubmit) create.mutate(); }}
          autoFocus
        />
        <TextInput
          label={t('list.createModal.goalLabel')}
          value={goal}
          placeholder={t('list.createModal.goalPlaceholder')}
          onChange={(e) => setGoal(e.target.value)}
        />
        {create.isError && <FormError message={(create.error as Error).message} />}
      </div>
    </Modal>
  );
}
