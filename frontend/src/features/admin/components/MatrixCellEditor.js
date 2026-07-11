import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { trainPromptsApi } from '../../../api/gateway';
export const MATRIX_CALL_TYPES = [
    { id: 'cold_call', label: 'Cold Call' },
    { id: 'discovery', label: 'Discovery' },
    { id: 'demo', label: 'Demo' },
    { id: 'closing', label: 'Closing' },
    { id: 'negotiation', label: 'Negotiation' },
];
export const MATRIX_DIFFICULTIES = [
    { id: 'warm', label: 'Warm', color: 'bg-green-900/30 border-green-700/50', textColor: 'text-green-400' },
    { id: 'realistic', label: 'Realistic', color: 'bg-yellow-900/30 border-yellow-700/50', textColor: 'text-yellow-400' },
    { id: 'brutal', label: 'Brutal', color: 'bg-red-900/30 border-red-700/50', textColor: 'text-red-400' },
];
export function MatrixCellEditor({ callTypeId, difficultyId, difficultyLabel, difficultyStyle, overrideMap, globalMap, tenantDefaultMap, tenantId, queryClient, }) {
    const [open, setOpen] = useState(false);
    const [editValue, setEditValue] = useState('');
    const [showGlobal, setShowGlobal] = useState(false);
    const [resetConfirm, setResetConfirm] = useState(null);
    const [resetError, setResetError] = useState(null);
    const promptKey = `chat_matrix_${callTypeId}_${difficultyId}`;
    const isOverridden = promptKey in overrideMap;
    const globalDefault = globalMap[promptKey] ?? '';
    const tenantDefault = tenantDefaultMap[promptKey] ?? '';
    const hasTenantDefault = promptKey in tenantDefaultMap;
    const displayText = isOverridden ? overrideMap[promptKey] : globalDefault;
    const saveMutation = useMutation({
        mutationFn: (text) => trainPromptsApi.setOverride(tenantId, promptKey, text),
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: ['train-prompt-overrides', tenantId] });
            setOpen(false);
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
            setOpen(false);
        },
    });
    const resetGlobalMutation = useMutation({
        mutationFn: () => trainPromptsApi.deleteOverride(tenantId, promptKey),
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: ['train-prompt-overrides', tenantId] });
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
            void queryClient.invalidateQueries({ queryKey: ['train-prompt-overrides', tenantId] });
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
    return (_jsxs(_Fragment, { children: [_jsxs("button", { onClick: handleOpen, className: `w-full text-left px-3 py-2 rounded-lg border text-xs transition-colors hover:opacity-90 ${difficultyStyle.color}`, children: [_jsxs("div", { className: "flex items-center gap-1.5 mb-1", children: [_jsx("span", { className: `font-medium ${difficultyStyle.textColor}`, children: difficultyLabel }), isOverridden
                                ? _jsx("span", { className: "text-xs opacity-70 text-white", children: "\u2022 custom" })
                                : _jsx("span", { className: "text-xs text-gray-600", children: "\u2022 default" }), hasTenantDefault && _jsx("span", { className: "text-xs text-purple-400 opacity-70", children: "\u2022 baseline" })] }), _jsx("p", { className: "text-gray-400 leading-relaxed line-clamp-2", children: displayText ? displayText.slice(0, 80) + (displayText.length > 80 ? '…' : '') : _jsx("span", { className: "italic text-gray-600", children: "empty" }) })] }), open && (_jsx("div", { className: "fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4", onClick: () => setOpen(false), children: _jsxs("div", { className: "bg-gray-900 border border-gray-700 rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col", onClick: (e) => e.stopPropagation(), children: [_jsxs("div", { className: "flex items-center justify-between px-5 py-4 border-b border-gray-700", children: [_jsxs("div", { children: [_jsxs("p", { className: "text-sm font-semibold text-white", children: [MATRIX_CALL_TYPES.find((c) => c.id === callTypeId)?.label, " \u2014 ", difficultyLabel] }), _jsxs("p", { className: "text-xs text-gray-500 mt-0.5", children: [promptKey, " \u00B7", ' ', isOverridden
                                                    ? _jsx("span", { className: "text-brand-400", children: "custom override" })
                                                    : _jsx("span", { className: "text-gray-500", children: "global default" }), hasTenantDefault && _jsx("span", { className: "text-purple-400", children: " \u00B7 has baseline" })] })] }), _jsx("button", { onClick: () => setOpen(false), className: "text-gray-400 hover:text-white", children: _jsx("svg", { className: "w-5 h-5", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: _jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M6 18L18 6M6 6l12 12" }) }) })] }), _jsxs("div", { className: "flex-1 overflow-y-auto p-5 space-y-4", children: [_jsxs("div", { children: [_jsx("label", { className: "block text-xs font-medium text-gray-400 mb-1.5", children: isOverridden ? 'Workspace override' : 'Editing global default (will become workspace override on save)' }), _jsx("textarea", { rows: 12, value: editValue, onChange: (e) => setEditValue(e.target.value), className: "w-full bg-gray-800 border border-gray-600 rounded-lg px-3 py-2 text-sm text-gray-100 font-mono focus:outline-none focus:ring-2 focus:ring-brand-500 resize-y" })] }), tenantDefault && (_jsxs("div", { children: [_jsx("p", { className: "text-xs text-purple-500 mb-1", children: "Your baseline (reference):" }), _jsx("div", { className: "bg-gray-800/50 border border-purple-900/40 rounded-lg px-3 py-2 text-xs text-gray-500 font-mono whitespace-pre-wrap max-h-32 overflow-y-auto", children: tenantDefault })] })), isOverridden && globalDefault && (_jsxs("div", { children: [_jsxs("button", { onClick: () => setShowGlobal((v) => !v), className: "text-xs text-gray-500 hover:text-gray-300 transition-colors flex items-center gap-1", children: [_jsx("span", { children: showGlobal ? '▾' : '▸' }), " Global default (reference)"] }), showGlobal && (_jsx("div", { className: "mt-2 bg-gray-800/50 border border-gray-700 rounded-lg px-3 py-2 text-xs text-gray-500 font-mono whitespace-pre-wrap max-h-40 overflow-y-auto", children: globalDefault }))] }))] }), _jsxs("div", { className: "flex items-center justify-between gap-3 px-5 py-4 border-t border-gray-700", children: [_jsxs("div", { className: "flex items-center gap-3", children: [isOverridden && (hasTenantDefault ? (resetConfirm === 'default' ? (_jsxs("span", { className: "flex items-center gap-2 text-xs", children: [_jsx("span", { className: "text-gray-400", children: "Reset to baseline?" }), _jsx("button", { onClick: () => resetToDefaultMutation.mutate(), disabled: resetToDefaultMutation.isPending, className: "text-purple-400 hover:text-purple-300 font-medium", children: "Confirm" }), _jsx("button", { onClick: () => setResetConfirm(null), className: "text-gray-500 hover:text-gray-400", children: "Cancel" })] })) : (_jsx("button", { onClick: () => setResetConfirm('default'), className: "text-xs text-purple-400 hover:text-purple-300 transition-colors", children: "Reset to baseline" }))) : (_jsx("span", { className: "text-xs text-gray-600 cursor-default", title: "Save a baseline first using 'Save as baseline'", children: "Reset to baseline" }))), isOverridden && (resetConfirm === 'global' ? (_jsxs("span", { className: "flex items-center gap-2 text-xs", children: [_jsx("span", { className: "text-gray-400", children: "Reset to global?" }), _jsx("button", { onClick: () => resetGlobalMutation.mutate(), disabled: resetGlobalMutation.isPending, className: "text-red-400 hover:text-red-300 font-medium", children: "Confirm" }), _jsx("button", { onClick: () => setResetConfirm(null), className: "text-gray-500 hover:text-gray-400", children: "Cancel" })] })) : (_jsx("button", { onClick: () => setResetConfirm('global'), className: "text-xs text-red-400 hover:text-red-300 transition-colors", children: "Reset to global default" })))] }), resetError && (_jsx("p", { className: "text-xs text-red-400 mt-1", children: resetError })), _jsxs("div", { className: "flex gap-2", children: [_jsx("button", { onClick: () => setOpen(false), className: "px-4 py-2 text-sm text-gray-400 rounded-lg hover:bg-gray-800", children: "Cancel" }), _jsx("button", { onClick: () => saveDefaultMutation.mutate(editValue), disabled: saveDefaultMutation.isPending, className: "px-4 py-2 bg-purple-700 text-white text-sm font-medium rounded-lg hover:bg-purple-600 disabled:opacity-50", children: saveDefaultMutation.isPending ? 'Saving…' : 'Save as baseline' }), _jsx("button", { onClick: () => saveMutation.mutate(editValue), disabled: saveMutation.isPending, className: "px-4 py-2 bg-brand-600 text-white text-sm font-medium rounded-lg hover:bg-brand-700 disabled:opacity-50", children: saveMutation.isPending ? 'Saving…' : 'Save Override' })] })] })] }) }))] }));
}
