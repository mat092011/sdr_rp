import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import './i18n';
import './index.css';
import { captureAuthHashParams } from './lib/inviteTokens';

// Must run before React renders — Supabase's async detectSessionInUrl (and the
// <Navigate> routes) clear the hash before the lazy-loaded auth pages can read it.
// Snapshot the tokens synchronously here, then rewrite the path.
captureAuthHashParams();
const _h = new URLSearchParams(window.location.hash.slice(1));
const _t = _h.get('type');
if (_t === 'invite' && window.location.pathname !== '/accept-invite') {
  window.history.replaceState(null, '', '/accept-invite' + window.location.hash);
} else if (_t === 'recovery' && window.location.pathname !== '/reset-password') {
  window.history.replaceState(null, '', '/reset-password' + window.location.hash);
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>,
);
