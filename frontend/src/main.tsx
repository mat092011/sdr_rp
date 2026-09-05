import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { PostHogProvider } from '@posthog/react';
import posthog from 'posthog-js';
import App from './App';
import './i18n';
import './index.css';
import { analyticsEnabled, registerAnalytics } from './lib/analytics';
import { registerFocusModality } from './lib/focusModality';

// This is the browser-only entry — entry-server.tsx imports App directly and never
// comes through here — so the SDK is imported and initialised at this single point.
// No `typeof window` guard is needed, and the prerender never sees posthog-js.
registerAnalytics(posthog);

// Two document listeners, no React involvement, and the attribute they set is
// read only by CSS — so this belongs beside the SDK init rather than in a
// provider. It is here and not in entry-server.tsx on purpose: the prerendered
// documents must come out with no such attribute on them.
registerFocusModality();

const tree = (
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>
);

ReactDOM.createRoot(document.getElementById('root')!).render(
  analyticsEnabled ? <PostHogProvider client={posthog}>{tree}</PostHogProvider> : tree,
);
