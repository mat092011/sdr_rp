import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { trainPromptsApi } from '../../../api/gateway';
import { SYSTEM_PROMPT_META } from './PromptEditor';
import { MATRIX_CALL_TYPES, MATRIX_DIFFICULTIES } from './MatrixCellEditor';
// ── Inline editor for system prompts ──────────────────────────────────────────
function GlobalPromptEditor({ promptKey, label, description, globalMap, }) {
    const queryClient = useQueryClient();
    const { t } = useTranslation();
    const [editValue, setEditValue] = useState(null);
    const [saved, setSaved] = useState(false);
    const currentValue = globalMap[promptKey] ?? '';
    const isEditing = editValue !== null;
    const saveMutation = useMutation({
        mutationFn: (text) => trainPromptsApi.setGlobalDefault(promptKey, text),
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: ['train-prompt-globals'] });
            setEditValue(null);
            setSaved(true);
            setTimeout(() => setSaved(false), 2500);
        },
    });
    return (_jsxs("div", { className: "bg-gray-900 border border-gray-700 rounded-xl p-4 space-y-2", children: [_jsxs("div", { className: "flex items-center gap-2", children: [_jsx("span", { className: "text-sm font-medium text-white", children: label }), currentValue
                        ? _jsx("span", { className: "text-xs px-1.5 py-0.5 rounded-full bg-gray-800 text-gray-400 border border-gray-700", children: t('admin.prompts.set') })
                        : _jsx("span", { className: "text-xs px-1.5 py-0.5 rounded-full bg-red-900/30 text-red-400 border border-red-700/50", children: t('admin.prompts.empty') })] }), _jsx("p", { className: "text-xs text-gray-500", children: description }), isEditing ? (_jsxs("div", { className: "space-y-3", children: [_jsx("textarea", { rows: 10, value: editValue, onChange: (e) => setEditValue(e.target.value), className: "w-full bg-gray-800 border border-gray-600 rounded-lg px-3 py-2 text-sm text-gray-100 font-mono focus:outline-none focus:ring-2 focus:ring-brand-500 resize-y" }), _jsxs("div", { className: "flex gap-2", children: [_jsx("button", { onClick: () => saveMutation.mutate(editValue), disabled: saveMutation.isPending || editValue.trim() === '', className: "px-3 py-1.5 bg-brand-600 text-white text-xs font-medium rounded-lg hover:bg-brand-700 disabled:opacity-50", children: saveMutation.isPending ? t('common.saving') : t('admin.prompts.saveGlobal') }), _jsx("button", { onClick: () => setEditValue(null), className: "px-3 py-1.5 text-gray-400 text-xs font-medium rounded-lg hover:bg-gray-800", children: t('common.cancel') })] })] })) : (_jsxs("div", { className: "space-y-2", children: [_jsx("div", { className: "bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-xs text-gray-300 font-mono whitespace-pre-wrap max-h-48 overflow-y-auto cursor-pointer hover:border-gray-500 transition-colors", onClick: () => setEditValue(currentValue), children: currentValue
                            ? currentValue
                            : _jsx("span", { className: "italic text-gray-600", children: t('admin.prompts.noGlobalDefault') }) }), saved && _jsx("p", { className: "text-xs text-green-400", children: t('common.saved') })] }))] }));
}
// ── Modal cell editor for matrix prompts ──────────────────────────────────────
function GlobalMatrixCellEditor({ callTypeId, difficultyId, difficultyLabel, difficultyStyle, globalMap, }) {
    const queryClient = useQueryClient();
    const { t } = useTranslation();
    const [open, setOpen] = useState(false);
    const [editValue, setEditValue] = useState('');
    const promptKey = `chat_matrix_${callTypeId}_${difficultyId}`;
    const currentValue = globalMap[promptKey] ?? '';
    const saveMutation = useMutation({
        mutationFn: (text) => trainPromptsApi.setGlobalDefault(promptKey, text),
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: ['train-prompt-globals'] });
            setOpen(false);
        },
    });
    const handleOpen = () => {
        setEditValue(currentValue);
        setOpen(true);
    };
    return (_jsxs(_Fragment, { children: [_jsxs("button", { onClick: handleOpen, className: `w-full text-left px-3 py-2 rounded-lg border text-xs transition-colors hover:opacity-90 ${difficultyStyle.color}`, children: [_jsxs("div", { className: "flex items-center gap-1.5 mb-1", children: [_jsx("span", { className: `font-medium ${difficultyStyle.textColor}`, children: difficultyLabel }), currentValue
                                ? _jsxs("span", { className: "text-xs text-gray-500", children: ["\u2022 ", t('admin.prompts.set')] })
                                : _jsxs("span", { className: "text-xs text-red-500", children: ["\u2022 ", t('admin.prompts.empty')] })] }), _jsx("p", { className: "text-gray-400 leading-relaxed line-clamp-2", children: currentValue
                            ? currentValue.slice(0, 80) + (currentValue.length > 80 ? '…' : '')
                            : _jsx("span", { className: "italic text-gray-600", children: t('admin.prompts.empty') }) })] }), open && (_jsx("div", { className: "fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4", onClick: () => setOpen(false), children: _jsxs("div", { className: "bg-gray-900 border border-gray-700 rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col", onClick: (e) => e.stopPropagation(), children: [_jsxs("div", { className: "flex items-center justify-between px-5 py-4 border-b border-gray-700", children: [_jsxs("div", { children: [_jsxs("p", { className: "text-sm font-semibold text-white", children: [MATRIX_CALL_TYPES.find((c) => c.id === callTypeId)?.label, " \u2014 ", difficultyLabel] }), _jsxs("p", { className: "text-xs text-gray-500 mt-0.5", children: [promptKey, " \u00B7 ", _jsx("span", { className: "text-amber-400", children: t('admin.prompts.globalDefault') })] })] }), _jsx("button", { onClick: () => setOpen(false), className: "text-gray-400 hover:text-white", children: _jsx("svg", { className: "w-5 h-5", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: _jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M6 18L18 6M6 6l12 12" }) }) })] }), _jsxs("div", { className: "flex-1 overflow-y-auto p-5", children: [_jsx("label", { className: "block text-xs font-medium text-gray-400 mb-1.5", children: t('admin.prompts.globalDefaultLabel') }), _jsx("textarea", { rows: 14, value: editValue, onChange: (e) => setEditValue(e.target.value), className: "w-full bg-gray-800 border border-gray-600 rounded-lg px-3 py-2 text-sm text-gray-100 font-mono focus:outline-none focus:ring-2 focus:ring-brand-500 resize-y" })] }), _jsxs("div", { className: "flex justify-end gap-2 px-5 py-4 border-t border-gray-700", children: [_jsx("button", { onClick: () => setOpen(false), className: "px-4 py-2 text-sm text-gray-400 rounded-lg hover:bg-gray-800", children: t('common.cancel') }), _jsx("button", { onClick: () => saveMutation.mutate(editValue), disabled: saveMutation.isPending || editValue.trim() === '', className: "px-4 py-2 bg-brand-600 text-white text-sm font-medium rounded-lg hover:bg-brand-700 disabled:opacity-50", children: saveMutation.isPending ? t('common.saving') : t('admin.prompts.saveGlobal') })] })] }) }))] }));
}
// ── Tab root ──────────────────────────────────────────────────────────────────
export function GlobalPromptsTab() {
    const { t } = useTranslation();
    const [activeTab, setActiveTab] = useState('matrix');
    const { data: globals = [], isLoading } = useQuery({
        queryKey: ['train-prompt-globals'],
        queryFn: () => trainPromptsApi.getGlobalDefaults(),
    });
    const globalMap = Object.fromEntries(globals.map((g) => [g.promptKey, g.promptText]));
    if (isLoading) {
        return (_jsx("div", { className: "flex justify-center py-12", children: _jsx("div", { className: "w-6 h-6 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" }) }));
    }
    return (_jsxs("div", { className: "space-y-5", children: [_jsx("div", { className: "bg-amber-900/20 border border-amber-700/40 rounded-lg px-4 py-2.5 text-xs text-amber-300", children: t('admin.prompts.globalWarning') }), _jsx("div", { className: "flex items-center gap-1 p-1 bg-gray-800 rounded-lg w-fit", children: [['matrix', t('admin.prompts.behaviorMatrix')], ['system', t('admin.prompts.systemPrompts')]].map(([id, label]) => (_jsx("button", { onClick: () => setActiveTab(id), className: `px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${activeTab === id ? 'bg-gray-900 text-white' : 'text-gray-400 hover:text-white'}`, children: label }, id))) }), activeTab === 'matrix' && (_jsxs("div", { children: [_jsx("p", { className: "text-sm text-gray-400 mb-4", children: t('admin.prompts.globalMatrixDescription') }), _jsx("div", { className: "overflow-x-auto", children: _jsxs("table", { className: "w-full border-collapse", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { className: "text-left text-xs font-medium text-gray-500 pb-2 pr-3 w-32", children: t('admin.prompts.callType') }), MATRIX_DIFFICULTIES.map((d) => (_jsx("th", { className: `text-xs font-semibold pb-2 px-2 text-center ${d.textColor}`, children: d.label }, d.id)))] }) }), _jsx("tbody", { children: MATRIX_CALL_TYPES.map((ct) => (_jsxs("tr", { children: [_jsx("td", { className: "text-xs font-medium text-gray-300 pr-3 py-1.5 align-top whitespace-nowrap", children: ct.label }), MATRIX_DIFFICULTIES.map((d) => (_jsx("td", { className: "px-1.5 py-1.5 align-top min-w-[160px]", children: _jsx(GlobalMatrixCellEditor, { callTypeId: ct.id, difficultyId: d.id, difficultyLabel: d.label, difficultyStyle: { color: d.color, textColor: d.textColor }, globalMap: globalMap }) }, d.id)))] }, ct.id))) })] }) })] })), activeTab === 'system' && (_jsxs("div", { className: "max-w-2xl space-y-4", children: [_jsx("p", { className: "text-sm text-gray-400", children: t('admin.prompts.globalSystemDescription') }), SYSTEM_PROMPT_META.map(({ key, label, description }) => (_jsx(GlobalPromptEditor, { promptKey: key, label: label, description: description, globalMap: globalMap }, key)))] }))] }));
}
