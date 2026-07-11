import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { trainPromptsApi } from '../../../api/gateway';
import { qk } from '../../../api/queryKeys';
import { ADMIN_LIVE_QUERY, STATIC_QUERY } from '../../../api/queryDefaults';
import { PromptEditor, SYSTEM_PROMPT_META } from './PromptEditor';
import { MatrixCellEditor, MATRIX_CALL_TYPES, MATRIX_DIFFICULTIES } from './MatrixCellEditor';
export function TrainPromptsTab({ tenantId }) {
    const queryClient = useQueryClient();
    const { t } = useTranslation();
    const [trainTab, setTrainTab] = useState('matrix');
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
        return _jsx("div", { className: "flex justify-center py-12", children: _jsx("div", { className: "w-6 h-6 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" }) });
    }
    return (_jsxs("div", { className: "space-y-5", children: [_jsx("div", { className: "flex items-center gap-1 p-1 bg-gray-800 rounded-lg w-fit", children: [['matrix', t('admin.prompts.behaviorMatrix')], ['system', t('admin.prompts.systemPrompts')]].map(([id, label]) => (_jsx("button", { onClick: () => setTrainTab(id), className: `px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${trainTab === id ? 'bg-gray-900 text-white' : 'text-gray-400 hover:text-white'}`, children: label }, id))) }), trainTab === 'matrix' && (_jsxs("div", { children: [_jsx("p", { className: "text-sm text-gray-400 mb-4", children: t('admin.prompts.matrixDescription') }), _jsx("div", { className: "overflow-x-auto", children: _jsxs("table", { className: "w-full border-collapse", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { className: "text-left text-xs font-medium text-gray-500 pb-2 pr-3 w-32", children: t('admin.prompts.callType') }), MATRIX_DIFFICULTIES.map((d) => (_jsx("th", { className: `text-xs font-semibold pb-2 px-2 text-center ${d.textColor}`, children: d.label }, d.id)))] }) }), _jsx("tbody", { children: MATRIX_CALL_TYPES.map((ct) => (_jsxs("tr", { children: [_jsx("td", { className: "text-xs font-medium text-gray-300 pr-3 py-1.5 align-top whitespace-nowrap", children: ct.label }), MATRIX_DIFFICULTIES.map((d) => (_jsx("td", { className: "px-1.5 py-1.5 align-top min-w-[160px]", children: _jsx(MatrixCellEditor, { callTypeId: ct.id, difficultyId: d.id, difficultyLabel: d.label, difficultyStyle: { color: d.color, textColor: d.textColor }, overrideMap: overrideMap, globalMap: globalMap, tenantDefaultMap: tenantDefaultMap, tenantId: tenantId, queryClient: queryClient }) }, d.id)))] }, ct.id))) })] }) })] })), trainTab === 'system' && (_jsxs("div", { className: "max-w-2xl space-y-4", children: [_jsx("p", { className: "text-sm text-gray-400", children: t('admin.prompts.systemDescription') }), SYSTEM_PROMPT_META.map(({ key, label, description }) => (_jsx(PromptEditor, { promptKey: key, label: label, description: description, overrideMap: overrideMap, globalMap: globalMap, tenantDefaultMap: tenantDefaultMap, tenantId: tenantId, queryClient: queryClient }, key)))] }))] }));
}
