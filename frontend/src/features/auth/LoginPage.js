import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
export function LoginPage() {
    const navigate = useNavigate();
    const { session, isLoading: authLoading } = useAuth();
    const [tab, setTab] = useState('password');
    useEffect(() => {
        if (!authLoading && session) {
            navigate('/campaigns', { replace: true });
        }
    }, [session, authLoading, navigate]);
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState(null);
    const [magicSent, setMagicSent] = useState(false);
    const [resetSent, setResetSent] = useState(false);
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
            setError('An unexpected error occurred. Please try again.');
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
            setError('An unexpected error occurred. Please try again.');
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
            setError('An unexpected error occurred. Please try again.');
        }
        finally {
            setIsLoading(false);
        }
    };
    const inputClass = 'w-full bg-gray-800 border border-gray-700 text-white placeholder-gray-500 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent';
    return (_jsx("div", { className: "min-h-screen bg-gray-950 flex flex-col justify-center", children: _jsxs("div", { className: "sm:mx-auto sm:w-full sm:max-w-md px-4", children: [_jsx("div", { className: "flex justify-center mb-8", children: _jsxs("div", { className: "flex items-center gap-2", children: [_jsx("div", { className: "w-9 h-9 rounded-lg bg-brand-600 flex items-center justify-center", children: _jsx("svg", { className: "w-5 h-5 text-white", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: _jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M13 10V3L4 14h7v7l9-11h-7z" }) }) }), _jsx("span", { className: "text-xl font-bold text-white tracking-tight", children: "Neurobound" })] }) }), _jsxs("div", { className: "bg-gray-900 rounded-2xl border border-gray-700 px-8 py-10", children: [_jsx("h1", { className: "text-2xl font-bold text-white text-center mb-1", children: "Sign in to your workspace" }), _jsx("p", { className: "text-sm text-gray-400 text-center mb-8", children: "AI-powered sales enablement platform" }), _jsx("div", { className: "flex rounded-lg border border-gray-700 bg-gray-800/50 p-1 mb-6", children: ['password', 'magic', 'forgot'].map((t) => (_jsx("button", { type: "button", onClick: () => { setTab(t); setError(null); setMagicSent(false); setResetSent(false); }, className: `flex-1 text-sm font-medium py-1.5 rounded-md transition-colors ${tab === t
                                    ? 'bg-brand-600 text-white shadow-sm'
                                    : 'text-gray-400 hover:text-white'}`, children: t === 'password' ? 'Password' : t === 'magic' ? 'Magic Link' : 'Reset' }, t))) }), error && (_jsx("div", { className: "mb-4 bg-red-900/20 border border-red-800 rounded-lg px-4 py-3 text-sm text-red-400", children: error })), tab === 'password' && (_jsxs("form", { onSubmit: handlePasswordLogin, className: "space-y-4", children: [_jsxs("div", { children: [_jsx("label", { htmlFor: "email", className: "block text-sm font-medium text-gray-300 mb-1", children: "Work email" }), _jsx("input", { id: "email", type: "email", autoComplete: "email", required: true, value: email, onChange: (e) => setEmail(e.target.value), placeholder: "you@company.com", className: inputClass })] }), _jsxs("div", { children: [_jsx("label", { htmlFor: "password", className: "block text-sm font-medium text-gray-300 mb-1", children: "Password" }), _jsx("input", { id: "password", type: "password", autoComplete: "current-password", required: true, value: password, onChange: (e) => setPassword(e.target.value), placeholder: "\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022", className: inputClass })] }), _jsx("button", { type: "submit", disabled: isLoading, className: "w-full bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white font-semibold py-2.5 rounded-lg text-sm transition-colors", children: isLoading ? 'Signing in...' : 'Sign in' })] })), tab === 'magic' && (_jsx(_Fragment, { children: magicSent ? (_jsxs("div", { className: "text-center py-4", children: [_jsx("div", { className: "w-12 h-12 rounded-full bg-green-900/30 border border-green-800 flex items-center justify-center mx-auto mb-3", children: _jsx("svg", { className: "w-6 h-6 text-green-400", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: _jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M5 13l4 4L19 7" }) }) }), _jsx("p", { className: "text-sm font-medium text-white mb-1", children: "Check your inbox" }), _jsxs("p", { className: "text-sm text-gray-400", children: ["We sent a sign-in link to ", _jsx("span", { className: "font-medium text-gray-200", children: email })] }), _jsx("button", { type: "button", onClick: () => { setMagicSent(false); setEmail(''); }, className: "mt-4 text-sm text-brand-400 hover:text-brand-300", children: "Use a different email" })] })) : (_jsxs("form", { onSubmit: handleMagicLink, className: "space-y-4", children: [_jsxs("div", { children: [_jsx("label", { htmlFor: "magic-email", className: "block text-sm font-medium text-gray-300 mb-1", children: "Work email" }), _jsx("input", { id: "magic-email", type: "email", autoComplete: "email", required: true, value: email, onChange: (e) => setEmail(e.target.value), placeholder: "you@company.com", className: inputClass })] }), _jsx("p", { className: "text-xs text-gray-500", children: "We will send you a secure, one-click sign-in link. No password required." }), _jsx("button", { type: "submit", disabled: isLoading, className: "w-full bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white font-semibold py-2.5 rounded-lg text-sm transition-colors", children: isLoading ? 'Sending...' : 'Send magic link' })] })) })), tab === 'forgot' && (_jsx(_Fragment, { children: resetSent ? (_jsxs("div", { className: "text-center py-4", children: [_jsx("div", { className: "w-12 h-12 rounded-full bg-green-900/30 border border-green-800 flex items-center justify-center mx-auto mb-3", children: _jsx("svg", { className: "w-6 h-6 text-green-400", fill: "none", viewBox: "0 0 24 24", stroke: "currentColor", children: _jsx("path", { strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: 2, d: "M5 13l4 4L19 7" }) }) }), _jsx("p", { className: "text-sm font-medium text-white mb-1", children: "Check your inbox" }), _jsxs("p", { className: "text-sm text-gray-400", children: ["We sent a password reset link to ", _jsx("span", { className: "font-medium text-gray-200", children: email })] }), _jsx("button", { type: "button", onClick: () => { setResetSent(false); setEmail(''); }, className: "mt-4 text-sm text-brand-400 hover:text-brand-300", children: "Use a different email" })] })) : (_jsxs("form", { onSubmit: handleForgotPassword, className: "space-y-4", children: [_jsxs("div", { children: [_jsx("label", { htmlFor: "reset-email", className: "block text-sm font-medium text-gray-300 mb-1", children: "Work email" }), _jsx("input", { id: "reset-email", type: "email", autoComplete: "email", required: true, value: email, onChange: (e) => setEmail(e.target.value), placeholder: "you@company.com", className: inputClass })] }), _jsx("p", { className: "text-xs text-gray-500", children: "We will email you a link to reset your password." }), _jsx("button", { type: "submit", disabled: isLoading, className: "w-full bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white font-semibold py-2.5 rounded-lg text-sm transition-colors", children: isLoading ? 'Sending…' : 'Send reset link' })] })) }))] }), _jsxs("p", { className: "text-center text-xs text-gray-600 mt-6", children: ["Having trouble? Contact", ' ', _jsx("a", { href: "mailto:support@sdrplatform.com", className: "text-gray-500 underline hover:text-gray-300", children: "support@sdrplatform.com" })] })] }) }));
}
