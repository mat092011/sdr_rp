import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { trainPromptsApi } from '../../../api/gateway';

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
  tenantId,
  queryClient,
}: {
  promptKey: string;
  label: string;
  description: string;
  overrideMap: Record<string, string>;
  globalMap: Record<string, string>;
  tenantId: string;
  queryClient: ReturnType<typeof useQueryClient>;
}) {
  const [editValue, setEditValue] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const isOverridden = promptKey in overrideMap;
  const isEditing = editValue !== null;
  const globalDefault = globalMap[promptKey] ?? '';

  const saveMutation = useMutation({
    mutationFn: (text: string) => trainPromptsApi.setOverride(tenantId, promptKey, text),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['train-prompt-overrides', tenantId] });
      setEditValue(null);
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    },
  });

  const resetMutation = useMutation({
    mutationFn: () => trainPromptsApi.deleteOverride(tenantId, promptKey),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['train-prompt-overrides', tenantId] }),
  });

  return (
    <div className="bg-gray-900 border border-gray-700 rounded-xl p-4 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div>
          <span className="text-sm font-medium text-white">{label}</span>
          {isOverridden
            ? <span className="ml-2 text-xs px-1.5 py-0.5 rounded-full bg-brand-900 text-brand-400 border border-brand-700">custom</span>
            : <span className="ml-2 text-xs px-1.5 py-0.5 rounded-full bg-gray-800 text-gray-500 border border-gray-700">global default</span>
          }
        </div>
        {isOverridden && !isEditing && (
          <button
            onClick={() => resetMutation.mutate()}
            disabled={resetMutation.isPending}
            className="text-xs text-gray-500 hover:text-red-400 transition-colors"
          >
            Reset to global
          </button>
        )}
      </div>
      <p className="text-xs text-gray-500">{description}</p>

      {isEditing ? (
        <div className="space-y-3">
          <textarea
            rows={8}
            value={editValue}
            onChange={(e) => setEditValue(e.target.value)}
            className="w-full bg-gray-800 border border-gray-600 rounded-lg px-3 py-2 text-sm text-gray-100 font-mono focus:outline-none focus:ring-2 focus:ring-brand-500 resize-y"
          />
          {globalDefault && (
            <div>
              <p className="text-xs text-gray-600 mb-1">Global default (reference):</p>
              <div className="bg-gray-800/50 border border-gray-700 rounded-lg px-3 py-2 text-xs text-gray-500 font-mono whitespace-pre-wrap max-h-32 overflow-y-auto">
                {globalDefault}
              </div>
            </div>
          )}
          <div className="flex gap-2">
            <button
              onClick={() => saveMutation.mutate(editValue)}
              disabled={saveMutation.isPending}
              className="px-3 py-1.5 bg-brand-600 text-white text-xs font-medium rounded-lg hover:bg-brand-700 disabled:opacity-50"
            >
              {saveMutation.isPending ? 'Saving…' : 'Save'}
            </button>
            <button
              onClick={() => setEditValue(null)}
              className="px-3 py-1.5 text-gray-400 text-xs font-medium rounded-lg hover:bg-gray-800"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <div
            className="bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-xs text-gray-300 font-mono whitespace-pre-wrap max-h-48 overflow-y-auto cursor-pointer hover:border-gray-500 transition-colors"
            onClick={() => setEditValue(overrideMap[promptKey] ?? globalDefault)}
          >
            {isOverridden
              ? overrideMap[promptKey]
              : globalDefault
                ? <span className="text-gray-500">{globalDefault}</span>
                : <span className="italic text-gray-600">No default found — click to add override</span>
            }
          </div>
          {saved && <p className="text-xs text-green-400">Saved.</p>}
          {!isOverridden && (
            <button
              onClick={() => setEditValue(globalDefault)}
              className="text-xs text-brand-400 hover:text-brand-300 transition-colors"
            >
              + Override for this workspace
            </button>
          )}
        </div>
      )}
    </div>
  );
}
