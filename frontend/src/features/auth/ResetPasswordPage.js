import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { supabase } from '../../lib/supabase';
export function ResetPasswordPage() {
    const navigate = useNavigate();
    const { t } = useTranslation();
    const [password, setPassword] = useState('');
    const [confirm, setConfirm] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState(null);
    const ready = true;
    const handleSubmit = async (e) => {
        e.preventDefault();
        if (password !== confirm) {
            setError(t('auth.invite.passwordsDontMatch'));
            return;
        }
        if (password.length < 8) {
            setError(t('auth.invite.passwordTooShort'));
            return;
        }
        setError(null);
        setIsLoading(true);
        try {
            const { error: updateError } = await supabase.auth.updateUser({ password });
            if (updateError) {
                setError(updateError.message);
                return;
            }
            await supabase.auth.signOut();
            navigate('/login', { replace: true });
        }
        finally {
            setIsLoading(false);
        }
    };
    return (_jsx("div", { className: "min-h-screen bg-gray-50 flex flex-col justify-center", children: _jsxs("div", { className: "sm:mx-auto sm:w-full sm:max-w-md", children: [_jsx("div", { className: "flex justify-center mb-8", children: _jsxs("div", { className: "flex items-center gap-2", children: [_jsx("div", { className: "w-9 h-9 rounded-lg bg-brand-600 flex items-center justify-center", children: _jsx("svg", { className: "w-5 h-5 text-white", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: _jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M13 10V3L4 14h7v7l9-11h-7z" }) }) }), _jsx("span", { className: "text-xl font-bold text-gray-900 tracking-tight", children: "Neurobound" })] }) }), _jsxs("div", { className: "bg-white rounded-2xl shadow-sm border border-gray-200 px-8 py-10", children: [_jsx("h1", { className: "text-2xl font-bold text-gray-900 text-center mb-1", children: t('auth.reset.title') }), _jsx("p", { className: "text-sm text-gray-500 text-center mb-8", children: t('auth.reset.subtitle') }), ready && (_jsxs("form", { onSubmit: handleSubmit, className: "space-y-4", children: [error && (_jsx("div", { className: "bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-sm text-red-700", children: error })), _jsxs("div", { children: [_jsx("label", { htmlFor: "new-password", className: "block text-sm font-medium text-gray-700 mb-1", children: t('auth.reset.newPassword') }), _jsx("input", { id: "new-password", type: "password", autoComplete: "new-password", required: true, value: password, onChange: (e) => setPassword(e.target.value), placeholder: t('auth.reset.newPlaceholder'), className: "w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent" })] }), _jsxs("div", { children: [_jsx("label", { htmlFor: "confirm-password", className: "block text-sm font-medium text-gray-700 mb-1", children: t('auth.reset.confirmPassword') }), _jsx("input", { id: "confirm-password", type: "password", autoComplete: "new-password", required: true, value: confirm, onChange: (e) => setConfirm(e.target.value), placeholder: t('auth.reset.confirmPlaceholder'), className: "w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent" })] }), _jsx("button", { type: "submit", disabled: isLoading, className: "w-full bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white font-semibold py-2.5 rounded-lg text-sm transition-colors", children: isLoading ? t('auth.reset.savingNew') : t('auth.reset.saveNew') })] }))] })] }) }));
}
