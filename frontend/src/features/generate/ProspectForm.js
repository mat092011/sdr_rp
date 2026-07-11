import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
const schema = z.object({
    prospectName: z.string().min(1),
    prospectTitle: z.string().min(1),
    prospectCompany: z.string().min(1),
    signal: z.string().optional(),
    socialProof: z.string().optional(),
    framework: z.enum(['A', 'B', 'C', 'D']),
    senderName: z.string().optional(),
    senderTitle: z.string().optional(),
});
const FRAMEWORK_IDS = ['A', 'B', 'C', 'D'];
const INPUT_STYLE = {
    background: 'rgba(3, 11, 26, 0.7)',
    border: '1px solid rgba(77, 120, 255, 0.3)',
    color: '#f0f4ff',
};
export function ProspectForm({ onSubmit, isLoading, defaultValues }) {
    const { t } = useTranslation();
    const { register, handleSubmit, watch, setValue, formState: { errors }, } = useForm({
        defaultValues: {
            framework: 'A',
            ...defaultValues,
        },
    });
    const selectedFramework = watch('framework');
    const handleFormSubmit = (raw) => {
        try {
            const validated = schema.parse(raw);
            onSubmit(validated);
        }
        catch (err) {
            if (err instanceof z.ZodError) {
                console.error('Validation error', err.errors);
            }
        }
    };
    return (_jsxs("form", { onSubmit: handleSubmit(handleFormSubmit), className: "space-y-6", children: [_jsxs("div", { children: [_jsx("h3", { className: "text-sm font-semibold text-[#f0f4ff] mb-3", children: t('generate.prospect') }), _jsxs("div", { className: "grid grid-cols-1 sm:grid-cols-3 gap-4", children: [_jsxs("div", { children: [_jsxs("label", { className: "block text-xs font-medium text-[#85a8ff] mb-1", children: [t('generate.fullName'), " ", _jsx("span", { className: "text-red-400", children: "*" })] }), _jsx("input", { ...register('prospectName'), placeholder: t('generate.prospectNamePlaceholder'), className: "w-full px-3 py-2 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#0033e6] placeholder-[#3a5299]", style: INPUT_STYLE }), errors.prospectName && (_jsx("p", { className: "text-xs text-red-400 mt-1", children: t('generate.prospectNameRequired') }))] }), _jsxs("div", { children: [_jsxs("label", { className: "block text-xs font-medium text-[#85a8ff] mb-1", children: [t('generate.titleLabel'), " ", _jsx("span", { className: "text-red-400", children: "*" })] }), _jsx("input", { ...register('prospectTitle'), placeholder: t('generate.prospectTitlePlaceholder'), className: "w-full px-3 py-2 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#0033e6] placeholder-[#3a5299]", style: INPUT_STYLE }), errors.prospectTitle && (_jsx("p", { className: "text-xs text-red-400 mt-1", children: t('generate.prospectTitleRequired') }))] }), _jsxs("div", { children: [_jsxs("label", { className: "block text-xs font-medium text-[#85a8ff] mb-1", children: [t('generate.company'), " ", _jsx("span", { className: "text-red-400", children: "*" })] }), _jsx("input", { ...register('prospectCompany'), placeholder: t('generate.prospectCompanyPlaceholder'), className: "w-full px-3 py-2 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#0033e6] placeholder-[#3a5299]", style: INPUT_STYLE }), errors.prospectCompany && (_jsx("p", { className: "text-xs text-red-400 mt-1", children: t('generate.companyRequired') }))] })] })] }), _jsxs("div", { children: [_jsxs("label", { className: "block text-xs font-medium text-[#85a8ff] mb-1", children: [t('generate.triggerSignal'), " ", _jsx("span", { className: "text-[#3a5299] font-normal", children: t('train.optional') })] }), _jsx("textarea", { ...register('signal'), rows: 2, placeholder: t('generate.triggerSignalPlaceholder'), className: "w-full px-3 py-2 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#0033e6] resize-none placeholder-[#3a5299]", style: INPUT_STYLE })] }), _jsxs("div", { children: [_jsxs("label", { className: "block text-xs font-medium text-[#85a8ff] mb-1", children: [t('generate.socialProof'), " ", _jsx("span", { className: "text-[#3a5299] font-normal", children: t('train.optional') })] }), _jsx("input", { ...register('socialProof'), placeholder: t('generate.socialProofPlaceholder'), className: "w-full px-3 py-2 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#0033e6] placeholder-[#3a5299]", style: INPUT_STYLE })] }), _jsxs("div", { children: [_jsx("h3", { className: "text-sm font-semibold text-[#f0f4ff] mb-3", children: t('generate.emailFramework') }), _jsx("div", { className: "grid grid-cols-1 sm:grid-cols-2 gap-3", children: FRAMEWORK_IDS.map((id) => (_jsxs("button", { type: "button", onClick: () => setValue('framework', id), className: "text-left p-4 rounded-xl transition-all", style: {
                                background: selectedFramework === id
                                    ? 'rgba(0, 51, 230, 0.2)'
                                    : 'rgba(3, 11, 26, 0.5)',
                                border: selectedFramework === id
                                    ? '1px solid rgba(0, 120, 255, 0.5)'
                                    : '1px solid rgba(77, 120, 255, 0.15)',
                            }, children: [_jsxs("div", { className: "flex items-center justify-between mb-1", children: [_jsx("span", { className: "text-sm font-semibold text-[#f0f4ff]", children: t(`generate.framework.${id}.name`) }), _jsx("span", { className: "text-xs font-medium px-2 py-0.5 rounded-full", style: {
                                                background: selectedFramework === id
                                                    ? 'rgba(0, 51, 230, 0.3)'
                                                    : 'rgba(77, 120, 255, 0.1)',
                                                color: selectedFramework === id ? '#85a8ff' : '#4d78ff',
                                            }, children: t(`generate.framework.${id}.tagline`) })] }), _jsx("p", { className: "text-xs text-[#4d78ff] leading-relaxed", children: t(`generate.framework.${id}.description`) })] }, id))) }), _jsx("input", { type: "hidden", ...register('framework') })] }), _jsxs("div", { children: [_jsxs("h3", { className: "text-sm font-semibold text-[#f0f4ff] mb-3", children: [t('generate.sender'), " ", _jsx("span", { className: "text-[#3a5299] font-normal text-xs", children: t('train.optional') })] }), _jsxs("div", { className: "grid grid-cols-2 gap-4", children: [_jsxs("div", { children: [_jsx("label", { className: "block text-xs font-medium text-[#85a8ff] mb-1", children: t('generate.yourName') }), _jsx("input", { ...register('senderName'), placeholder: t('generate.senderNamePlaceholder'), className: "w-full px-3 py-2 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#0033e6] placeholder-[#3a5299]", style: INPUT_STYLE })] }), _jsxs("div", { children: [_jsx("label", { className: "block text-xs font-medium text-[#85a8ff] mb-1", children: t('generate.yourTitle') }), _jsx("input", { ...register('senderTitle'), placeholder: t('generate.senderTitlePlaceholder'), className: "w-full px-3 py-2 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#0033e6] placeholder-[#3a5299]", style: INPUT_STYLE })] })] })] }), _jsx("button", { type: "submit", disabled: isLoading, className: "w-full disabled:opacity-50 text-white font-semibold py-3 rounded-xl text-sm transition-all flex items-center justify-center gap-2", style: {
                    background: 'linear-gradient(135deg, #0033e6, #00b4ff)',
                    boxShadow: isLoading ? 'none' : '0 4px 20px rgba(0, 51, 230, 0.35)',
                }, children: isLoading ? (_jsxs(_Fragment, { children: [_jsx("div", { className: "w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" }), t('generate.generating')] })) : (t('generate.generateEmails')) })] }));
}
