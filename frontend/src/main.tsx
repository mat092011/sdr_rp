import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import './i18n';
import './index.css';
import { analyticsEnabled, registerAnalytics } from './lib/analytics';
import { loadLanguage } from './i18n';
import { readInitialLanguage } from './i18n/initialLanguage';
import { registerFocusModality } from './lib/focusModality';

// This is the browser-only entry — entry-server.tsx imports App directly and never
// comes through here — so the SDK is loaded and initialised at this single point.
// No `typeof window` guard is needed, and the prerender never sees posthog-js.
//
// It is a dynamic import, and that is a size decision: the SDK is 250 KB of the
// bundle, and a static import put all of it in the entry chunk that every
// marketing page blocks on. The fetch still starts here, during module
// evaluation, so the visit is recorded within a few hundred milliseconds of the
// page rather than after hydration — the cookieless pre-consent pageview that
// `cookieless_mode: 'on_reject'` exists for is kept, it just arrives slightly
// later. Not awaited: nothing on screen should wait for analytics.
//
// The guard also means a build without a key never downloads the SDK at all,
// which is every local, CI and fork build.
if (analyticsEnabled) {
  void import('posthog-js').then(({ default: posthog }) => {
    registerAnalytics(posthog);
  });
}

// `PostHogProvider` from `@posthog/react` used to wrap the tree. It was removed
// with the static import: nothing in the app calls `usePostHog()` or any other
// hook from that package — the app reads the client through `getAnalytics()` —
// so the provider supplied a context with no consumers. Pageviews do not depend
// on it either; `capture_pageview: 'history_change'` hooks the History API
// inside the SDK.

// Two document listeners, no React involvement, and the attribute they set is
// read only by CSS — so this belongs beside the SDK init rather than in a
// provider. It is here and not in entry-server.tsx on purpose: the prerendered
// documents must come out with no such attribute on them.
registerFocusModality();

// Only English ships in the bundle, so anyone arriving on /de, /ru or /uk — or
// carrying that preference into the app — needs their dictionaries before React
// runs. This mounts with `createRoot`, not `hydrateRoot`, so the prerendered
// markup is replaced rather than adopted: render before the dictionary is here
// and the visitor watches the German page they were served flip to English and
// back. English resolves without a fetch, which is the common case.
const initialLanguage = readInitialLanguage(window.location.pathname);

void loadLanguage(initialLanguage).then(() => {
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </React.StrictMode>,
  );
});
