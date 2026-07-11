import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { trainPromptsApi } from '../../../api/gateway';
import { qk } from '../../../api/queryKeys';
import { ADMIN_LIVE_QUERY, STATIC_QUERY } from '../../../api/queryDefaults';
import { PromptEditor, SYSTEM_PROMPT_META } from './PromptEditor';
import { MatrixCellEditor, MATRIX_CALL_TYPES, MATRIX_DIFFICULTIES } from './MatrixCellEditor';

type TrainTab = 'system' | 'matrix';

export function TrainPromptsTab({ tenantId }: { tenantId: string }) {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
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
    return <div className="flex justify-center py-12"><div className="w-6 h-6 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" /></div>;
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-1 p-1 bg-gray-800 rounded-lg w-fit">
        {([['matrix', t('admin.prompts.behaviorMatrix')], ['system', t('admin.prompts.systemPrompts')]] as [TrainTab, string][]).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTrainTab(id)}
            className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${trainTab === id ? 'bg-gray-900 text-white' : 'text-gray-400 hover:text-white'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {trainTab === 'matrix' && (
        <div>
          <p className="text-sm text-gray-400 mb-4">
            {t('admin.prompts.matrixDescription')}
          </p>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr>
                  <th className="text-left text-xs font-medium text-gray-500 pb-2 pr-3 w-32">{t('admin.prompts.callType')}</th>
                  {MATRIX_DIFFICULTIES.map((d) => (
                    <th key={d.id} className={`text-xs font-semibold pb-2 px-2 text-center ${d.textColor}`}>
                      {d.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {MATRIX_CALL_TYPES.map((ct) => (
                  <tr key={ct.id}>
                    <td className="text-xs font-medium text-gray-300 pr-3 py-1.5 align-top whitespace-nowrap">{ct.label}</td>
                    {MATRIX_DIFFICULTIES.map((d) => (
                      <td key={d.id} className="px-1.5 py-1.5 align-top min-w-[160px]">
                        <MatrixCellEditor
                          callTypeId={ct.id}
                          difficultyId={d.id}
                          difficultyLabel={d.label}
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
          <p className="text-sm text-gray-400">
            {t('admin.prompts.systemDescription')}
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
