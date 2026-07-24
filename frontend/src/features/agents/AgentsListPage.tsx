import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { campaignApi } from '../../api/gateway';
import { qk } from '../../api/queryKeys';
import { Card, Spinner, EmptyState, Badge } from '../../components/ui';

// An Agent is a Campaign (extended in migration 0044). This lists the tenant's
// campaigns as agents and links into the Agent Creator surface.
export function AgentsListPage() {
  const { t } = useTranslation('agents');
  const navigate = useNavigate();

  const { data: agents = [], isLoading } = useQuery({
    queryKey: qk.campaigns,
    queryFn: () => campaignApi.list(),
  });

  if (isLoading) {
    return (
      <div className="flex justify-center py-20">
        <Spinner size="lg" />
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-10">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-content-primary">{t('list.title')}</h1>
        <p className="text-sm text-content-muted mt-1">{t('list.subtitle')}</p>
      </div>

      {agents.length === 0 ? (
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
    </div>
  );
}
