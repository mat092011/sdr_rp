import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { trainPromptsApi } from '../../../api/gateway';
import { qk } from '../../../api/queryKeys';
import { Spinner } from '../../../components/ui';
import { ADMIN_LIVE_QUERY, STATIC_QUERY } from '../../../api/queryDefaults';
import { PromptEditor } from './PromptEditor';
import { SYSTEM_PROMPT_META } from './promptMeta';
import { MatrixCellEditor } from './MatrixCellEditor';
import { MATRIX_CALL_TYPES, MATRIX_DIFFICULTIES } from './matrixOptions';

type TrainTab = 'system' | 'matrix';

export function TrainPromptsTab({ tenantId }: { tenantId: string }) {
  const { t } = useTranslation(['admin', 'train']);
  const queryClient = useQueryClient();
  const [trainTab, setTrainTab] = useState<TrainTab>('matrix');

  const { data: overrides = [], isLoading: overridesLoading } = useQuery({
    queryKey: qk.trainPromptOverrides(tenantId),
    queryFn: () => trainPromptsApi.getOverrides(tenantId),
    ...ADMIN_LIVE_QUERY,
  });

  const { data: globals = [], isLoading: globalsLoading } = useQuery({
    queryKey: qk.trainPromptGlobals,
    queryFn: () => trainPromptsApi.getGlobalDefaults(),
    ...STATIC_QUERY,
  });

  const { data: tenantDefaults = [], isLoading: tenantDefaultsLoading } = useQuery({
    queryKey: qk.trainPromptTenantDefaults(tenantId),
    queryFn: () => trainPromptsApi.getTenantDefaults(tenantId),
    ...STATIC_QUERY,
  });

  const overrideMap = Object.fromEntries(overrides.map((o) => [o.promptKey, o.promptText]));
  const globalMap = Object.fromEntries(globals.map((g) => [g.promptKey, g.promptText]));
  const tenantDefaultMap = Object.fromEntries(tenantDefaults.map((d) => [d.promptKey, d.promptText]));

  if (overridesLoading || globalsLoading || tenantDefaultsLoading) {
    return <div className="flex justify-center py-12"><Spinner /></div>;
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-1 p-1 bg-surface-input/60 rounded-lg w-fit">
        {(['matrix', 'system'] as TrainTab[]).map((id) => (
          <button
            key={id}
            onClick={() => setTrainTab(id)}
            className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${trainTab === id ? 'bg-surface-card text-content-primary' : 'text-content-muted hover:text-content-primary'}`}
          >
            {id === 'matrix' ? t('tenantAdmin.trainPrompts.matrixTab') : t('tenantAdmin.trainPrompts.systemTab')}
          </button>
        ))}
      </div>

      {trainTab === 'matrix' && (
        <div>
          <p className="text-sm text-content-muted mb-4">
            {t('tenantAdmin.trainPrompts.matrixDesc')}
          </p>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr>
                  <th className="text-left text-xs font-medium text-content-faint pb-2 pr-3 w-32">{t('tenantAdmin.trainPrompts.callTypeColumn')}</th>
                  {MATRIX_DIFFICULTIES.map((d) => (
                    <th key={d.id} className={`text-xs font-semibold pb-2 px-2 text-center ${d.textColor}`}>
                      {t(`difficulty.${d.id}.label`, { ns: 'train' })}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {MATRIX_CALL_TYPES.map((ct) => (
                  <tr key={ct.id}>
                    <td className="text-xs font-medium text-content-secondary pr-3 py-1.5 align-top whitespace-nowrap">{t(`callTypes.${ct.id}`, { ns: 'train' })}</td>
                    {MATRIX_DIFFICULTIES.map((d) => (
                      <td key={d.id} className="px-1.5 py-1.5 align-top min-w-[160px]">
                        <MatrixCellEditor
                          callTypeId={ct.id}
                          difficultyId={d.id}
                          difficultyLabel={t(`difficulty.${d.id}.label`, { ns: 'train' })}
                          difficultyStyle={{ color: d.color, textColor: d.textColor }}
                          overrideMap={overrideMap}
                          globalMap={globalMap}
                          tenantDefaultMap={tenantDefaultMap}
                          tenantId={tenantId}
                          queryClient={queryClient}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {trainTab === 'system' && (
        <div className="max-w-2xl space-y-4">
          <p className="text-sm text-content-muted">
            {t('tenantAdmin.trainPrompts.systemDesc')}
          </p>
          {SYSTEM_PROMPT_META.map(({ key, label, description }) => (
            <PromptEditor
              key={key}
              promptKey={key}
              label={label}
              description={description}
              overrideMap={overrideMap}
              globalMap={globalMap}
              tenantDefaultMap={tenantDefaultMap}
              tenantId={tenantId}
              queryClient={queryClient}
            />
          ))}
        </div>
      )}
    </div>
  );
}
