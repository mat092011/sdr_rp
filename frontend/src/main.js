import { jsx as _jsx } from "react/jsx-runtime";
import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import './i18n';
import './index.css';
// Must run before React renders — the <Navigate to="/generate"> route strips the hash
// before AuthContext.useEffect can read it, so we rewrite the path here first.
const _h = new URLSearchParams(window.location.hash.slice(1));
const _t = _h.get('type');
if (_t === 'invite' && window.location.pathname !== '/accept-invite') {
    window.history.replaceState(null, '', '/accept-invite' + window.location.hash);
}
else if (_t === 'recovery' && window.location.pathname !== '/reset-password') {
    window.history.replaceState(null, '', '/reset-password' + window.location.hash);
}
ReactDOM.createRoot(document.getElementById('root')).render(_jsx(React.StrictMode, { children: _jsx(BrowserRouter, { children: _jsx(App, {}) }) }));
