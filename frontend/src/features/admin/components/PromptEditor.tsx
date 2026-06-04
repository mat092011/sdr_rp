import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { trainPromptsApi } from '../../../api/gateway';
import { qk } from '../../../api/queryKeys';
import { useTransientFlag } from '../../../hooks/useTransientFlag';
import { MAX_TRAIN_PROMPT, validatePromptText, validationMessage } from '../utils/promptValidation';

export const SYSTEM_PROMPT_META: { key: string; label: string; description: string }[] = [
  { key: 'chat_system', label: 'Prospect System Prompt', description: 'Base wrapper. Variables: {{name}}, {{title}}, {{company}}, {{callType}}, {{language}}, {{difficultyLabel}}, {{difficultyPrompt}}' },
  { key: 'coach_system', label: 'Coach System Prompt', description: 'System prompt for post-call coaching analysis' },
];

export function PromptEditor({
  promptKey,
  label,
  description,
  overrideMap,
  globalMap,
  tenantDefaultMap,
  tenantId,
  queryClient,
}: {
  promptKey: string;
  label: string;
  description: string;
  overrideMap: Record<string, string>;
  globalMap: Record<string, string>;
  tenantDefaultMap: Record<string, string>;
  tenantId: string;
  queryClient: ReturnType<typeof useQueryClient>;
}) {
  const { t } = useTranslation('admin');
  const [editValue, setEditValue] = useState<string | null>(null);
  const [saved, flashSaved] = useTransientFlag(2500);
  const [resetConfirm, setResetConfirm] = useState<'global' | 'default' | null>(null);
  const [resetError, setResetError] = useState<string | null>(null);

  const isOverridden = promptKey in overrideMap;
  const isEditing = editValue !== null;
  const validation = validatePromptText(editValue ?? '', MAX_TRAIN_PROMPT);
  const validationMsg = validationMessage(validation, t);
  const globalDefault = globalMap[promptKey] ?? '';
  const tenantDefault = tenantDefaultMap[promptKey] ?? '';
  const hasTenantDefault = promptKey in tenantDefaultMap;

  const saveMutation = useMutation({
    mutationFn: (text: string) => trainPromptsApi.setOverride(tenantId, promptKey, text),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: qk.trainPromptOverrides(tenantId) });
      setEditValue(null);
      flashSaved();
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
      setEditValue(null);
      flashSaved();
    },
  });

  const resetGlobalMutation = useMutation({
    mutationFn: () => trainPromptsApi.deleteOverride(tenantId, promptKey),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: qk.trainPromptOverrides(tenantId) });
      setResetConfirm(null);
      setResetError(null);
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
    },
    onError: () => {
      setResetError('Reset failed — try again');
      setResetConfirm(null);
    },
  });

  return (
    <div className="bg-surface-card border border-brand/15 rounded-xl p-4 space-y-2">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-content-primary">{label}</span>
          {isOverridden
            ? <span className="text-xs px-1.5 py-0.5 rounded-full bg-brand/10 text-brand border border-brand/30">custom</span>
            : <span className="text-xs px-1.5 py-0.5 rounded-full bg-surface-input/60 text-content-faint border border-brand/15">global default</span>
          }
          {hasTenantDefault && (
            <span className="text-xs px-1.5 py-0.5 rounded-full bg-purple-900/40 text-purple-400 border border-purple-700/50">has baseline</span>
          )}
        </div>

        {isOverridden && !isEditing && (
          <div className="flex items-center gap-3">
            {hasTenantDefault ? (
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
            )}

            {resetConfirm === 'global' ? (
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
                className="text-xs text-content-faint hover:text-red-400 transition-colors"
              >
                Reset to global
              </button>
            )}
          </div>
        )}
        {resetError && (
          <p className="text-xs text-red-400 mt-1">{resetError}</p>
        )}
      </div>
      <p className="text-xs text-content-faint">{description}</p>

      {isEditing ? (
        <div className="space-y-3">
          <textarea
            rows={8}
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
          {(globalDefault || tenantDefault) && (
            <div className="space-y-2">
              {tenantDefault && (
                <div>
                  <p className="text-xs text-purple-500 mb-1">Your baseline (reference):</p>
                  <div className="bg-surface-input/40 border border-purple-900/40 rounded-lg px-3 py-2 text-xs text-content-faint font-mono whitespace-pre-wrap max-h-32 overflow-y-auto">
                    {tenantDefault}
                  </div>
                </div>
              )}
              {globalDefault && (
                <div>
                  <p className="text-xs text-content-faint mb-1">Global default (reference):</p>
                  <div className="bg-surface-input/40 border border-brand/15 rounded-lg px-3 py-2 text-xs text-content-faint font-mono whitespace-pre-wrap max-h-32 overflow-y-auto">
                    {globalDefault}
                  </div>
                </div>
              )}
            </div>
          )}
          <div className="flex gap-2">
            <button
              onClick={() => saveMutation.mutate(editValue)}
              disabled={saveMutation.isPending || !validation.ok}
              className="px-3 py-1.5 bg-brand-600 text-white text-xs font-medium rounded-lg hover:bg-brand-700 disabled:opacity-50"
            >
              {saveMutation.isPending ? 'Saving…' : 'Save'}
            </button>
            <button
              onClick={() => saveDefaultMutation.mutate(editValue)}
              disabled={saveDefaultMutation.isPending || !validation.ok}
              className="px-3 py-1.5 bg-purple-700 text-white text-xs font-medium rounded-lg hover:bg-purple-600 disabled:opacity-50"
            >
              {saveDefaultMutation.isPending ? 'Saving…' : 'Save as baseline'}
            </button>
            <button
              onClick={() => setEditValue(null)}
              className="px-3 py-1.5 text-content-muted text-xs font-medium rounded-lg hover:bg-brand/10"
            >
              Cancel
            </button>
          </div>
          {(saveMutation.isError || saveDefaultMutation.isError) && (
            <p className="text-xs text-red-400">
              {((saveMutation.error ?? saveDefaultMutation.error) as Error).message}
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          <div
            className="bg-surface-input/60 border border-brand/15 rounded-lg px-3 py-2 text-xs text-content-secondary font-mono whitespace-pre-wrap max-h-48 overflow-y-auto cursor-pointer hover:border-brand/40 transition-colors"
            onClick={() => setEditValue(overrideMap[promptKey] ?? globalDefault)}
          >
            {isOverridden
              ? overrideMap[promptKey]
              : globalDefault
                ? <span className="text-content-faint">{globalDefault}</span>
                : <span className="italic text-content-faint">No default found — click to add override</span>
            }
          </div>
          {saved && <p className="text-xs text-green-400">Saved.</p>}
          {!isOverridden && (
            <button
              onClick={() => setEditValue(globalDefault)}
              className="text-xs text-brand hover:text-content-muted transition-colors"
            >
              + Override for this workspace
            </button>
          )}
        </div>
      )}
    </div>
  );
}
