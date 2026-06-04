import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { trainPromptsApi } from '../../../api/gateway';
import { qk } from '../../../api/queryKeys';
import { MAX_TRAIN_PROMPT, validatePromptText, validationMessage } from '../utils/promptValidation';

export const MATRIX_CALL_TYPES: { id: string; label: string }[] = [
  { id: 'cold_call', label: 'Cold Call' },
  { id: 'discovery', label: 'Discovery' },
  { id: 'demo', label: 'Demo' },
  { id: 'closing', label: 'Closing' },
  { id: 'negotiation', label: 'Negotiation' },
];

export const MATRIX_DIFFICULTIES: { id: string; label: string; color: string; textColor: string }[] = [
  { id: 'warm', label: 'Warm', color: 'bg-green-900/30 border-green-700/50', textColor: 'text-green-400' },
  { id: 'realistic', label: 'Realistic', color: 'bg-yellow-900/30 border-yellow-700/50', textColor: 'text-yellow-400' },
  { id: 'brutal', label: 'Brutal', color: 'bg-red-900/30 border-red-700/50', textColor: 'text-red-400' },
];

export function MatrixCellEditor({
  callTypeId,
  difficultyId,
  difficultyLabel,
  difficultyStyle,
  overrideMap,
  globalMap,
  tenantDefaultMap,
  tenantId,
  queryClient,
}: {
  callTypeId: string;
  difficultyId: string;
  difficultyLabel: string;
  difficultyStyle: { color: string; textColor: string };
  overrideMap: Record<string, string>;
  globalMap: Record<string, string>;
  tenantDefaultMap: Record<string, string>;
  tenantId: string;
  queryClient: ReturnType<typeof useQueryClient>;
}) {
  const { t } = useTranslation(['train', 'admin']);
  const tAdmin: (key: string, vars?: Record<string, unknown>) => string = (key, vars) =>
    t(key, { ns: 'admin', ...vars }) as string;
  const [open, setOpen] = useState(false);
  const [editValue, setEditValue] = useState('');
  const [showGlobal, setShowGlobal] = useState(false);
  const [resetConfirm, setResetConfirm] = useState<'global' | 'default' | null>(null);
  const [resetError, setResetError] = useState<string | null>(null);

  const promptKey = `chat_matrix_${callTypeId}_${difficultyId}`;
  const isOverridden = promptKey in overrideMap;
  const globalDefault = globalMap[promptKey] ?? '';
  const tenantDefault = tenantDefaultMap[promptKey] ?? '';
  const hasTenantDefault = promptKey in tenantDefaultMap;
  const displayText = isOverridden ? overrideMap[promptKey] : globalDefault;
  const validation = validatePromptText(editValue, MAX_TRAIN_PROMPT);
  const validationMsg = validationMessage(validation, tAdmin);

  const saveMutation = useMutation({
    mutationFn: (text: string) => trainPromptsApi.setOverride(tenantId, promptKey, text),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: qk.trainPromptOverrides(tenantId) });
      setOpen(false);
    },
  });

  const saveDefaultMutation = useMutation({
    mutationFn: async (text: string) => {
      await trainPromptsApi.setTenantDefault(tenantId, promptKey, text);
      await trainPromptsApi.setOverride(tenantId, promptKey, text);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: qk.trainPromptTenantDefaults(tenantId) });
      void queryClient.invalidateQueries({ queryKey: qk.trainPromptOverrides(tenantId) });
      setOpen(false);
    },
  });

  const resetGlobalMutation = useMutation({
    mutationFn: () => trainPromptsApi.deleteOverride(tenantId, promptKey),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: qk.trainPromptOverrides(tenantId) });
      setResetConfirm(null);
      setResetError(null);
      setOpen(false);
    },
    onError: () => {
      setResetError('Reset failed — try again');
      setResetConfirm(null);
    },
  });

  const resetToDefaultMutation = useMutation({
    mutationFn: () => trainPromptsApi.setOverride(tenantId, promptKey, tenantDefault),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: qk.trainPromptOverrides(tenantId) });
      setResetConfirm(null);
      setResetError(null);
      setOpen(false);
    },
    onError: () => {
      setResetError('Reset failed — try again');
      setResetConfirm(null);
    },
  });

  const handleOpen = () => {
    setEditValue(overrideMap[promptKey] ?? globalDefault);
    setShowGlobal(false);
    setResetConfirm(null);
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
          {isOverridden
            ? <span className="text-xs opacity-70 text-content-primary">• custom</span>
            : <span className="text-xs text-content-faint">• default</span>
          }
          {hasTenantDefault && <span className="text-xs text-purple-400 opacity-70">• baseline</span>}
        </div>
        <p className="text-content-muted leading-relaxed line-clamp-2">
          {displayText ? displayText.slice(0, 80) + (displayText.length > 80 ? '…' : '') : <span className="italic text-content-faint">empty</span>}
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
                  {t(`callTypes.${callTypeId}`)} — {difficultyLabel}
                </p>
                <p className="text-xs text-content-faint mt-0.5">
                  {promptKey} ·{' '}
                  {isOverridden
                    ? <span className="text-brand">custom override</span>
                    : <span className="text-content-faint">global default</span>
                  }
                  {hasTenantDefault && <span className="text-purple-400"> · has baseline</span>}
                </p>
              </div>
              <button onClick={() => setOpen(false)} className="text-content-muted hover:text-content-primary">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-content-muted mb-1.5">
                  {isOverridden ? 'Workspace override' : 'Editing global default (will become workspace override on save)'}
                </label>
                <textarea
                  rows={12}
                  value={editValue}
                  onChange={(e) => setEditValue(e.target.value)}
                  className="w-full bg-surface-input/60 border border-brand/20 rounded-lg px-3 py-2 text-sm text-content-primary font-mono focus:outline-none focus:ring-2 focus:ring-brand-500 resize-y"
                />
                <div className="flex items-center justify-between text-xs mt-2">
                  <span className={editValue.length > MAX_TRAIN_PROMPT ? 'text-red-400' : 'text-content-faint'}>
                    {tAdmin('superAdmin.aiPrompts.validation.charCount', { count: editValue.length, max: MAX_TRAIN_PROMPT })}
                  </span>
                  {validationMsg && <span className="text-red-400">{validationMsg}</span>}
                </div>
                {(saveMutation.isError || saveDefaultMutation.isError) && (
                  <p className="text-xs text-red-400 mt-2">
                    {((saveMutation.error ?? saveDefaultMutation.error) as Error).message}
                  </p>
                )}
              </div>

              {tenantDefault && (
                <div>
                  <p className="text-xs text-purple-500 mb-1">Your baseline (reference):</p>
                  <div className="bg-surface-input/40 border border-purple-900/40 rounded-lg px-3 py-2 text-xs text-content-faint font-mono whitespace-pre-wrap max-h-32 overflow-y-auto">
                    {tenantDefault}
                  </div>
                </div>
              )}

              {isOverridden && globalDefault && (
                <div>
                  <button
                    onClick={() => setShowGlobal((v) => !v)}
                    className="text-xs text-content-faint hover:text-content-secondary transition-colors flex items-center gap-1"
                  >
                    <span>{showGlobal ? '▾' : '▸'}</span> Global default (reference)
                  </button>
                  {showGlobal && (
                    <div className="mt-2 bg-surface-input/40 border border-brand/15 rounded-lg px-3 py-2 text-xs text-content-faint font-mono whitespace-pre-wrap max-h-40 overflow-y-auto">
                      {globalDefault}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-3 px-5 py-4 border-t border-brand/15">
              <div className="flex items-center gap-3">
                {isOverridden && (
                  hasTenantDefault ? (
                    resetConfirm === 'default' ? (
                      <span className="flex items-center gap-2 text-xs">
                        <span className="text-content-muted">Reset to baseline?</span>
                        <button
                          onClick={() => resetToDefaultMutation.mutate()}
                          disabled={resetToDefaultMutation.isPending}
                          className="text-purple-400 hover:text-purple-300 font-medium"
                        >
                          Confirm
                        </button>
                        <button onClick={() => setResetConfirm(null)} className="text-content-faint hover:text-content-muted">
                          Cancel
                        </button>
                      </span>
                    ) : (
                      <button
                        onClick={() => setResetConfirm('default')}
                        className="text-xs text-purple-400 hover:text-purple-300 transition-colors"
                      >
                        Reset to baseline
                      </button>
                    )
                  ) : (
                    <span className="text-xs text-content-faint cursor-default" title="Save a baseline first using 'Save as baseline'">
                      Reset to baseline
                    </span>
                  )
                )}

                {isOverridden && (
                  resetConfirm === 'global' ? (
                    <span className="flex items-center gap-2 text-xs">
                      <span className="text-content-muted">Reset to global?</span>
                      <button
                        onClick={() => resetGlobalMutation.mutate()}
                        disabled={resetGlobalMutation.isPending}
                        className="text-red-400 hover:text-red-300 font-medium"
                      >
                        Confirm
                      </button>
                      <button onClick={() => setResetConfirm(null)} className="text-content-faint hover:text-content-muted">
                        Cancel
                      </button>
                    </span>
                  ) : (
                    <button
                      onClick={() => setResetConfirm('global')}
                      className="text-xs text-red-400 hover:text-red-300 transition-colors"
                    >
                      Reset to global default
                    </button>
                  )
                )}
              </div>
              {resetError && (
                <p className="text-xs text-red-400 mt-1">{resetError}</p>
              )}

              <div className="flex gap-2">
                <button onClick={() => setOpen(false)} className="px-4 py-2 text-sm text-content-muted rounded-lg hover:bg-brand/10">
                  Cancel
                </button>
                <button
                  onClick={() => saveDefaultMutation.mutate(editValue)}
                  disabled={saveDefaultMutation.isPending || !validation.ok}
                  className="px-4 py-2 bg-purple-700 text-white text-sm font-medium rounded-lg hover:bg-purple-600 disabled:opacity-50"
                >
                  {saveDefaultMutation.isPending ? 'Saving…' : 'Save as baseline'}
                </button>
                <button
                  onClick={() => saveMutation.mutate(editValue)}
                  disabled={saveMutation.isPending || !validation.ok}
                  className="px-4 py-2 bg-brand-600 text-white text-sm font-medium rounded-lg hover:bg-brand-700 disabled:opacity-50"
                >
                  {saveMutation.isPending ? 'Saving…' : 'Save Override'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
