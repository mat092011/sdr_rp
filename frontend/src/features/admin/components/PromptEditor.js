import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { trainPromptsApi } from '../../../api/gateway';
export const SYSTEM_PROMPT_META = [
    { key: 'chat_system', label: 'Prospect System Prompt', description: 'Base wrapper. Variables: {{name}}, {{title}}, {{company}}, {{callType}}, {{language}}, {{difficultyLabel}}, {{difficultyPrompt}}' },
    { key: 'coach_system', label: 'Coach System Prompt', description: 'System prompt for post-call coaching analysis' },
];
export function PromptEditor({ promptKey, label, description, overrideMap, globalMap, tenantDefaultMap, tenantId, queryClient, }) {
    const [editValue, setEditValue] = useState(null);
    const [saved, setSaved] = useState(false);
    const [resetConfirm, setResetConfirm] = useState(null);
    const [resetError, setResetError] = useState(null);
    const isOverridden = promptKey in overrideMap;
    const isEditing = editValue !== null;
    const globalDefault = globalMap[promptKey] ?? '';
    const tenantDefault = tenantDefaultMap[promptKey] ?? '';
    const hasTenantDefault = promptKey in tenantDefaultMap;
    const saveMutation = useMutation({
        mutationFn: (text) => trainPromptsApi.setOverride(tenantId, promptKey, text),
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: ['train-prompt-overrides', tenantId] });
            setEditValue(null);
            setSaved(true);
            setTimeout(() => setSaved(false), 2500);
        },
    });
    const saveDefaultMutation = useMutation({
        mutationFn: async (text) => {
            await trainPromptsApi.setTenantDefault(tenantId, promptKey, text);
            await trainPromptsApi.setOverride(tenantId, promptKey, text);
        },
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: ['train-prompt-tenant-defaults', tenantId] });
            void queryClient.invalidateQueries({ queryKey: ['train-prompt-overrides', tenantId] });
            setEditValue(null);
            setSaved(true);
            setTimeout(() => setSaved(false), 2500);
        },
    });
    const resetGlobalMutation = useMutation({
        mutationFn: () => trainPromptsApi.deleteOverride(tenantId, promptKey),
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: ['train-prompt-overrides', tenantId] });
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
            void queryClient.invalidateQueries({ queryKey: ['train-prompt-overrides', tenantId] });
            setResetConfirm(null);
            setResetError(null);
        },
        onError: () => {
            setResetError('Reset failed — try again');
            setResetConfirm(null);
        },
    });
    return (_jsxs("div", { className: "bg-gray-900 border border-gray-700 rounded-xl p-4 space-y-2", children: [_jsxs("div", { className: "flex items-center justify-between gap-2 flex-wrap", children: [_jsxs("div", { className: "flex items-center gap-2", children: [_jsx("span", { className: "text-sm font-medium text-white", children: label }), isOverridden
                                ? _jsx("span", { className: "text-xs px-1.5 py-0.5 rounded-full bg-brand-900 text-brand-400 border border-brand-700", children: "custom" })
                                : _jsx("span", { className: "text-xs px-1.5 py-0.5 rounded-full bg-gray-800 text-gray-500 border border-gray-700", children: "global default" }), hasTenantDefault && (_jsx("span", { className: "text-xs px-1.5 py-0.5 rounded-full bg-purple-900/40 text-purple-400 border border-purple-700/50", children: "has baseline" }))] }), isOverridden && !isEditing && (_jsxs("div", { className: "flex items-center gap-3", children: [hasTenantDefault ? (resetConfirm === 'default' ? (_jsxs("span", { className: "flex items-center gap-2 text-xs", children: [_jsx("span", { className: "text-gray-400", children: "Reset to baseline?" }), _jsx("button", { onClick: () => resetToDefaultMutation.mutate(), disabled: resetToDefaultMutation.isPending, className: "text-purple-400 hover:text-purple-300 font-medium", children: "Confirm" }), _jsx("button", { onClick: () => setResetConfirm(null), className: "text-gray-500 hover:text-gray-400", children: "Cancel" })] })) : (_jsx("button", { onClick: () => setResetConfirm('default'), className: "text-xs text-purple-400 hover:text-purple-300 transition-colors", children: "Reset to baseline" }))) : (_jsx("span", { className: "text-xs text-gray-600 cursor-default", title: "Save a baseline first using 'Save as baseline'", children: "Reset to baseline" })), resetConfirm === 'global' ? (_jsxs("span", { className: "flex items-center gap-2 text-xs", children: [_jsx("span", { className: "text-gray-400", children: "Reset to global?" }), _jsx("button", { onClick: () => resetGlobalMutation.mutate(), disabled: resetGlobalMutation.isPending, className: "text-red-400 hover:text-red-300 font-medium", children: "Confirm" }), _jsx("button", { onClick: () => setResetConfirm(null), className: "text-gray-500 hover:text-gray-400", children: "Cancel" })] })) : (_jsx("button", { onClick: () => setResetConfirm('global'), className: "text-xs text-gray-500 hover:text-red-400 transition-colors", children: "Reset to global" }))] })), resetError && (_jsx("p", { className: "text-xs text-red-400 mt-1", children: resetError }))] }), _jsx("p", { className: "text-xs text-gray-500", children: description }), isEditing ? (_jsxs("div", { className: "space-y-3", children: [_jsx("textarea", { rows: 8, value: editValue, onChange: (e) => setEditValue(e.target.value), className: "w-full bg-gray-800 border border-gray-600 rounded-lg px-3 py-2 text-sm text-gray-100 font-mono focus:outline-none focus:ring-2 focus:ring-brand-500 resize-y" }), (globalDefault || tenantDefault) && (_jsxs("div", { className: "space-y-2", children: [tenantDefault && (_jsxs("div", { children: [_jsx("p", { className: "text-xs text-purple-500 mb-1", children: "Your baseline (reference):" }), _jsx("div", { className: "bg-gray-800/50 border border-purple-900/40 rounded-lg px-3 py-2 text-xs text-gray-500 font-mono whitespace-pre-wrap max-h-32 overflow-y-auto", children: tenantDefault })] })), globalDefault && (_jsxs("div", { children: [_jsx("p", { className: "text-xs text-gray-600 mb-1", children: "Global default (reference):" }), _jsx("div", { className: "bg-gray-800/50 border border-gray-700 rounded-lg px-3 py-2 text-xs text-gray-500 font-mono whitespace-pre-wrap max-h-32 overflow-y-auto", children: globalDefault })] }))] })), _jsxs("div", { className: "flex gap-2", children: [_jsx("button", { onClick: () => saveMutation.mutate(editValue), disabled: saveMutation.isPending, className: "px-3 py-1.5 bg-brand-600 text-white text-xs font-medium rounded-lg hover:bg-brand-700 disabled:opacity-50", children: saveMutation.isPending ? 'Saving…' : 'Save' }), _jsx("button", { onClick: () => saveDefaultMutation.mutate(editValue), disabled: saveDefaultMutation.isPending, className: "px-3 py-1.5 bg-purple-700 text-white text-xs font-medium rounded-lg hover:bg-purple-600 disabled:opacity-50", children: saveDefaultMutation.isPending ? 'Saving…' : 'Save as baseline' }), _jsx("button", { onClick: () => setEditValue(null), className: "px-3 py-1.5 text-gray-400 text-xs font-medium rounded-lg hover:bg-gray-800", children: "Cancel" })] })] })) : (_jsxs("div", { className: "space-y-2", children: [_jsx("div", { className: "bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-xs text-gray-300 font-mono whitespace-pre-wrap max-h-48 overflow-y-auto cursor-pointer hover:border-gray-500 transition-colors", onClick: () => setEditValue(overrideMap[promptKey] ?? globalDefault), children: isOverridden
                            ? overrideMap[promptKey]
                            : globalDefault
                                ? _jsx("span", { className: "text-gray-500", children: globalDefault })
                                : _jsx("span", { className: "italic text-gray-600", children: "No default found \u2014 click to add override" }) }), saved && _jsx("p", { className: "text-xs text-green-400", children: "Saved." }), !isOverridden && (_jsx("button", { onClick: () => setEditValue(globalDefault), className: "text-xs text-brand-400 hover:text-brand-300 transition-colors", children: "+ Override for this workspace" }))] }))] }));
}
