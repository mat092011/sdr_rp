import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { LoginTabs } from './components/LoginTabs';
import { PasswordForm } from './components/PasswordForm';
import { MagicLinkForm } from './components/MagicLinkForm';
import { ForgotPasswordForm } from './components/ForgotPasswordForm';
export function LoginPage() {
    const navigate = useNavigate();
    const { t } = useTranslation();
    const { session, isLoading: authLoading } = useAuth();
    const [tab, setTab] = useState('password');
    useEffect(() => {
        if (!authLoading && session) {
            navigate('/dashboard', { replace: true });
        }
    }, [session, authLoading, navigate]);
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState(null);
    const [magicSent, setMagicSent] = useState(false);
    const [resetSent, setResetSent] = useState(false);
    const inputClass = 'w-full bg-gray-800 border border-gray-700 text-white placeholder-gray-500 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent';
    const handlePasswordLogin = async (e) => {
        e.preventDefault();
        setError(null);
        setIsLoading(true);
        try {
            const { error: authError } = await supabase.auth.signInWithPassword({ email, password });
            if (authError) {
                setError(authError.message);
                return;
            }
        }
        catch {
            setError(t('auth.unexpectedError'));
        }
        finally {
            setIsLoading(false);
        }
    };
    const handleForgotPassword = async (e) => {
        e.preventDefault();
        setError(null);
        setIsLoading(true);
        try {
            const { error: authError } = await supabase.auth.resetPasswordForEmail(email, {
                redirectTo: `${window.location.origin}/reset-password`,
            });
            if (authError) {
                setError(authError.message);
                return;
            }
            setResetSent(true);
        }
        catch {
            setError(t('auth.unexpectedError'));
        }
        finally {
            setIsLoading(false);
        }
    };
    const handleMagicLink = async (e) => {
        e.preventDefault();
        setError(null);
        setIsLoading(true);
        try {
            const { error: authError } = await supabase.auth.signInWithOtp({
                email,
                options: { emailRedirectTo: `${window.location.origin}/` },
            });
            if (authError) {
                setError(authError.message);
                return;
            }
            setMagicSent(true);
        }
        catch {
            setError(t('auth.unexpectedError'));
        }
        finally {
            setIsLoading(false);
        }
    };
    const handleTabChange = (newTab) => {
        setTab(newTab);
        setError(null);
        setMagicSent(false);
        setResetSent(false);
    };
    return (_jsx("div", { className: "min-h-screen bg-gray-950 flex flex-col justify-center", children: _jsxs("div", { className: "sm:mx-auto sm:w-full sm:max-w-md px-4", children: [_jsx("div", { className: "flex justify-center mb-8", children: _jsxs("div", { className: "flex items-center gap-2", children: [_jsx("div", { className: "w-9 h-9 rounded-lg bg-brand-600 flex items-center justify-center", children: _jsx("svg", { className: "w-5 h-5 text-white", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: _jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M13 10V3L4 14h7v7l9-11h-7z" }) }) }), _jsx("span", { className: "text-xl font-bold text-white tracking-tight", children: "Neurobound" })] }) }), _jsxs("div", { className: "bg-gray-900 rounded-2xl border border-gray-700 px-8 py-10", children: [_jsx("h1", { className: "text-2xl font-bold text-white text-center mb-1", children: t('auth.signInTitle') }), _jsx("p", { className: "text-sm text-gray-400 text-center mb-8", children: t('auth.signInSubtitle') }), _jsx(LoginTabs, { tab: tab, onTabChange: handleTabChange }), error && (_jsx("div", { className: "mb-4 bg-red-900/20 border border-red-800 rounded-lg px-4 py-3 text-sm text-red-400", children: error })), tab === 'password' && (_jsx(PasswordForm, { email: email, password: password, isLoading: isLoading, onEmailChange: setEmail, onPasswordChange: setPassword, onSubmit: handlePasswordLogin, inputClass: inputClass })), tab === 'magic' && (_jsx(MagicLinkForm, { email: email, isLoading: isLoading, magicSent: magicSent, onEmailChange: setEmail, onSubmit: handleMagicLink, onReset: () => { setMagicSent(false); setEmail(''); }, inputClass: inputClass })), tab === 'forgot' && (_jsx(ForgotPasswordForm, { email: email, isLoading: isLoading, resetSent: resetSent, onEmailChange: setEmail, onSubmit: handleForgotPassword, onReset: () => { setResetSent(false); setEmail(''); }, inputClass: inputClass }))] }), _jsxs("p", { className: "text-center text-xs text-gray-600 mt-6", children: [t('auth.havingTrouble'), ' ', _jsx("a", { href: "mailto:support@sdrplatform.com", className: "text-gray-500 underline hover:text-gray-300", children: "support@sdrplatform.com" })] })] }) }));
}
