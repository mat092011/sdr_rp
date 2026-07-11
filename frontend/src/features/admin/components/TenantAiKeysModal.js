import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { tenantApi } from '../../../api/gateway';
export function TenantAiKeysModal({ tenant, onClose }) {
    const queryClient = useQueryClient();
    const { t } = useTranslation();
    const [openaiKey, setOpenaiKey] = useState('');
    const [geminiKey, setGeminiKey] = useState('');
    const [anthropicKey, setAnthropicKey] = useState('');
    const [showKeys, setShowKeys] = useState({});
    const [saved, setSaved] = useState(false);
    const [error, setError] = useState(null);
    const { data: keyStatus } = useQuery({
        queryKey: ['ai-key-status', tenant.id],
        queryFn: () => tenantApi.getAiKeyStatus(tenant.id),
    });
    const saveMutation = useMutation({
        mutationFn: () => tenantApi.setAiKeys(tenant.id, {
            openaiKey: openaiKey || undefined,
            geminiKey: geminiKey || undefined,
            anthropicKey: anthropicKey || undefined,
        }),
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: ['ai-key-status', tenant.id] });
            setSaved(true);
            setError(null);
            setTimeout(() => setSaved(false), 3000);
        },
        onError: (err) => setError(err.message),
    });
    const toggleShow = (id) => setShowKeys((prev) => ({ ...prev, [id]: !prev[id] }));
    const fields = [
        { id: 'openai', label: t('admin.keys.openai'), value: openaiKey, set: setOpenaiKey, placeholder: 'sk-...', isSet: keyStatus?.openai },
        { id: 'gemini', label: t('admin.keys.gemini'), value: geminiKey, set: setGeminiKey, placeholder: 'AIza...', isSet: keyStatus?.gemini },
        { id: 'anthropic', label: t('admin.keys.anthropic'), value: anthropicKey, set: setAnthropicKey, placeholder: 'sk-ant-...', isSet: keyStatus?.anthropic },
    ];
    return (_jsx("div", { className: "fixed inset-0 z-50 flex items-center justify-center bg-black/50", onClick: onClose, children: _jsxs("div", { className: "bg-white rounded-2xl shadow-xl max-w-lg w-full mx-4 p-6", onClick: (e) => e.stopPropagation(), children: [_jsxs("div", { className: "flex items-center justify-between mb-2", children: [_jsxs("div", { children: [_jsx("h2", { className: "text-lg font-semibold text-gray-900", children: t('admin.keys.modalTitle') }), _jsx("p", { className: "text-sm text-gray-500", children: tenant.name })] }), _jsx("button", { onClick: onClose, className: "text-gray-400 hover:text-gray-600", children: _jsx("svg", { className: "w-5 h-5", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: _jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M6 18L18 6M6 6l12 12" }) }) })] }), _jsx("p", { className: "text-xs text-gray-500 mb-5", children: t('admin.keys.modalNote') }), error && _jsx("div", { className: "mb-4 bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-sm text-red-700", children: error }), saved && _jsx("div", { className: "mb-4 bg-green-50 border border-green-200 rounded-lg px-3 py-2 text-sm text-green-700", children: t('admin.keys.modalSaved') }), _jsx("div", { className: "space-y-5", children: fields.map(({ id, label, value, set, placeholder, isSet }) => (_jsxs("div", { children: [_jsxs("div", { className: "flex items-center justify-between mb-1", children: [_jsx("label", { className: "text-sm font-medium text-gray-700", children: label }), isSet !== undefined && (_jsx("span", { className: `text-xs font-medium px-2 py-0.5 rounded-full ${isSet ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`, children: isSet ? t('admin.keys.keySet') : t('admin.keys.notSet') }))] }), _jsxs("div", { className: "relative", children: [_jsx("input", { type: showKeys[id] ? 'text' : 'password', value: value, onChange: (e) => set(e.target.value), placeholder: isSet ? '••••••••••••••••' : placeholder, className: "w-full px-3 py-2.5 pr-10 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 font-mono" }), _jsx("button", { type: "button", onClick: () => toggleShow(id), className: "absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600", children: showKeys[id] ? (_jsx("svg", { className: "w-4 h-4", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: _jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" }) })) : (_jsxs("svg", { className: "w-4 h-4", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: [_jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M15 12a3 3 0 11-6 0 3 3 0 016 0z" }), _jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" })] })) })] })] }, id))) }), _jsxs("div", { className: "flex gap-3 mt-6", children: [_jsx("button", { type: "button", onClick: onClose, className: "flex-1 px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50", children: t('common.cancel') }), _jsx("button", { onClick: () => saveMutation.mutate(), disabled: saveMutation.isPending, className: "flex-1 px-4 py-2 text-sm font-medium text-white bg-brand-600 rounded-lg hover:bg-brand-700 disabled:opacity-50", children: saveMutation.isPending ? t('admin.keys.saving') : t('admin.keys.saveKeysBtn') })] })] }) }));
}
