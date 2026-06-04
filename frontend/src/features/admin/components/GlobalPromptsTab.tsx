import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { trainPromptsApi } from '../../../api/gateway';
import { qk } from '../../../api/queryKeys';
import { useTransientFlag } from '../../../hooks/useTransientFlag';
import { Spinner } from '../../../components/ui';
import { SYSTEM_PROMPT_META } from './PromptEditor';
import { MATRIX_CALL_TYPES, MATRIX_DIFFICULTIES } from './MatrixCellEditor';
import { MAX_TRAIN_PROMPT, validatePromptText, validationMessage } from '../utils/promptValidation';

type GlobalTab = 'system' | 'matrix';

// ── Inline editor for system prompts ──────────────────────────────────────────

function GlobalPromptEditor({
  promptKey,
  label,
  description,
  globalMap,
}: {
  promptKey: string;
  label: string;
  description: string;
  globalMap: Record<string, string>;
}) {
  const { t } = useTranslation('admin');
  const queryClient = useQueryClient();
  const [editValue, setEditValue] = useState<string | null>(null);
  const [saved, flashSaved] = useTransientFlag(2500);

  const currentValue = globalMap[promptKey] ?? '';
  const isEditing = editValue !== null;
  const validation = validatePromptText(editValue ?? '', MAX_TRAIN_PROMPT);
  const validationMsg = validationMessage(validation, t);

  const saveMutation = useMutation({
    mutationFn: (text: string) => trainPromptsApi.setGlobalDefault(promptKey, text),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: qk.trainPromptGlobals });
      setEditValue(null);
      flashSaved();
    },
  });

  return (
    <div className="bg-surface-card border border-brand/15 rounded-xl p-4 space-y-2">
      <div className="flex items-center gap-2">
        <span className="text-sm font-medium text-content-primary">{label}</span>
        {currentValue
          ? <span className="text-xs px-1.5 py-0.5 rounded-full bg-surface-input/60 text-content-muted border border-brand/15">set</span>
          : <span className="text-xs px-1.5 py-0.5 rounded-full bg-red-900/30 text-red-400 border border-red-700/50">empty</span>
        }
      </div>
      <p className="text-xs text-content-faint">{description}</p>

      {isEditing ? (
        <div className="space-y-3">
          <textarea
            rows={10}
            value={editValue}
            onChange={(e) => setEditValue(e.target.value)}
            className="w-full bg-surface-input/60 border border-brand/20 rounded-lg px-3 py-2 text-sm text-content-primary font-mono focus:outline-none focus:ring-2 focus:ring-brand-500 resize-y"
          />
          <div className="flex items-center justify-between text-xs">
            <span className={editValue.length > MAX_TRAIN_PROMPT ? 'text-red-400' : 'text-content-faint'}>
              {t('superAdmin.aiPrompts.validation.charCount', { count: editValue.length, max: MAX_TRAIN_PROMPT })}
            </span>
            {validationMsg && <span className="text-red-400">{validationMsg}</span>}
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => saveMutation.mutate(editValue)}
              disabled={saveMutation.isPending || !validation.ok}
              className="px-3 py-1.5 bg-brand-600 text-white text-xs font-medium rounded-lg hover:bg-brand-700 disabled:opacity-50"
            >
              {saveMutation.isPending ? 'Saving…' : 'Save global default'}
            </button>
            <button
              onClick={() => setEditValue(null)}
              className="px-3 py-1.5 text-content-muted text-xs font-medium rounded-lg hover:bg-brand/10"
            >
              Cancel
            </button>
          </div>
          {saveMutation.isError && (
            <p className="text-xs text-red-400">{(saveMutation.error as Error).message}</p>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          <div
            className="bg-surface-input/60 border border-brand/15 rounded-lg px-3 py-2 text-xs text-content-secondary font-mono whitespace-pre-wrap max-h-48 overflow-y-auto cursor-pointer hover:border-brand/40 transition-colors"
            onClick={() => setEditValue(currentValue)}
          >
            {currentValue
              ? currentValue
              : <span className="italic text-content-faint">No global default — click to add</span>
            }
          </div>
          {saved && <p className="text-xs text-green-400">Saved.</p>}
        </div>
      )}
    </div>
  );
}

// ── Modal cell editor for matrix prompts ──────────────────────────────────────

function GlobalMatrixCellEditor({
  callTypeId,
  difficultyId,
  difficultyLabel,
  difficultyStyle,
  globalMap,
}: {
  callTypeId: string;
  difficultyId: string;
  difficultyLabel: string;
  difficultyStyle: { color: string; textColor: string };
  globalMap: Record<string, string>;
}) {
  const { t } = useTranslation('admin');
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editValue, setEditValue] = useState('');

  const promptKey = `chat_matrix_${callTypeId}_${difficultyId}`;
  const currentValue = globalMap[promptKey] ?? '';
  const validation = validatePromptText(editValue, MAX_TRAIN_PROMPT);
  const validationMsg = validationMessage(validation, t);

  const saveMutation = useMutation({
    mutationFn: (text: string) => trainPromptsApi.setGlobalDefault(promptKey, text),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: qk.trainPromptGlobals });
      setOpen(false);
    },
  });

  const handleOpen = () => {
    setEditValue(currentValue);
    setOpen(true);
  };

  return (
    <>
      <button
        onClick={handleOpen}
        className={`w-full text-left px-3 py-2 rounded-lg border text-xs transition-colors hover:opacity-90 ${difficultyStyle.color}`}
      >
        <div className="flex items-center gap-1.5 mb-1">
          <span className={`font-medium ${difficultyStyle.textColor}`}>{difficultyLabel}</span>
          {currentValue
            ? <span className="text-xs text-content-faint">• set</span>
            : <span className="text-xs text-red-500">• empty</span>
          }
        </div>
        <p className="text-content-muted leading-relaxed line-clamp-2">
          {currentValue
            ? currentValue.slice(0, 80) + (currentValue.length > 80 ? '…' : '')
            : <span className="italic text-content-faint">empty</span>
          }
        </p>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setOpen(false)}>
          <div
            className="bg-surface-card border border-brand/15 rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-brand/15">
              <div>
                <p className="text-sm font-semibold text-content-primary">
                  {MATRIX_CALL_TYPES.find((c) => c.id === callTypeId)?.label} — {difficultyLabel}
                </p>
                <p className="text-xs text-content-faint mt-0.5">
                  {promptKey} · <span className="text-amber-400">global default</span>
                </p>
              </div>
              <button onClick={() => setOpen(false)} className="text-content-muted hover:text-content-primary">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              <label className="block text-xs font-medium text-content-muted mb-1.5">
                Global default — visible to all tenants unless overridden
              </label>
              <textarea
                rows={14}
                value={editValue}
                onChange={(e) => setEditValue(e.target.value)}
                className="w-full bg-surface-input/60 border border-brand/20 rounded-lg px-3 py-2 text-sm text-content-primary font-mono focus:outline-none focus:ring-2 focus:ring-brand-500 resize-y"
              />
              <div className="flex items-center justify-between text-xs mt-2">
                <span className={editValue.length > MAX_TRAIN_PROMPT ? 'text-red-400' : 'text-content-faint'}>
                  {t('superAdmin.aiPrompts.validation.charCount', { count: editValue.length, max: MAX_TRAIN_PROMPT })}
                </span>
                {validationMsg && <span className="text-red-400">{validationMsg}</span>}
              </div>
              {saveMutation.isError && (
                <p className="text-xs text-red-400 mt-2">{(saveMutation.error as Error).message}</p>
              )}
            </div>

            <div className="flex justify-end gap-2 px-5 py-4 border-t border-brand/15">
              <button onClick={() => setOpen(false)} className="px-4 py-2 text-sm text-content-muted rounded-lg hover:bg-brand/10">
                Cancel
              </button>
              <button
                onClick={() => saveMutation.mutate(editValue)}
                disabled={saveMutation.isPending || !validation.ok}
                className="px-4 py-2 bg-brand-600 text-white text-sm font-medium rounded-lg hover:bg-brand-700 disabled:opacity-50"
              >
                {saveMutation.isPending ? 'Saving…' : 'Save global default'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

// ── Tab root ──────────────────────────────────────────────────────────────────

export function GlobalPromptsTab() {
  const [activeTab, setActiveTab] = useState<GlobalTab>('matrix');

  const { data: globals = [], isLoading } = useQuery({
    queryKey: qk.trainPromptGlobals,
    queryFn: () => trainPromptsApi.getGlobalDefaults(),
  });

  const globalMap = Object.fromEntries(globals.map((g) => [g.promptKey, g.promptText]));

  if (isLoading) {
    return (
      <div className="flex justify-center py-12">
        <Spinner />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="bg-amber-900/20 border border-amber-700/40 rounded-lg px-4 py-2.5 text-xs text-amber-300">
        Editing global defaults. Changes affect all tenants that have not set their own override.
      </div>

      <div className="flex items-center gap-1 p-1 bg-surface-input/60 rounded-lg w-fit">
        {([['matrix', 'Behavior Matrix'], ['system', 'System Prompts']] as [GlobalTab, string][]).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setActiveTab(id)}
            className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${activeTab === id ? 'bg-surface-card text-content-primary' : 'text-content-muted hover:text-content-primary'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {activeTab === 'matrix' && (
        <div>
          <p className="text-sm text-content-muted mb-4">
            Global fallback prompt per cell (call type × difficulty). Tenants can override individually.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr>
                  <th className="text-left text-xs font-medium text-content-faint pb-2 pr-3 w-32">Call type</th>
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
                    <td className="text-xs font-medium text-content-secondary pr-3 py-1.5 align-top whitespace-nowrap">{ct.label}</td>
                    {MATRIX_DIFFICULTIES.map((d) => (
                      <td key={d.id} className="px-1.5 py-1.5 align-top min-w-[160px]">
                        <GlobalMatrixCellEditor
                          callTypeId={ct.id}
                          difficultyId={d.id}
                          difficultyLabel={d.label}
                          difficultyStyle={{ color: d.color, textColor: d.textColor }}
                          globalMap={globalMap}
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

      {activeTab === 'system' && (
        <div className="max-w-2xl space-y-4">
          <p className="text-sm text-content-muted">
            Global fallback system prompts. Applied to all tenants without their own override.
          </p>
          {SYSTEM_PROMPT_META.map(({ key, label, description }) => (
            <GlobalPromptEditor
              key={key}
              promptKey={key}
              label={label}
              description={description}
              globalMap={globalMap}
            />
          ))}
        </div>
      )}
    </div>
  );
}
