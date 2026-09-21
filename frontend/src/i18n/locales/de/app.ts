// The namespaces that only render behind sign-in. Loaded with the first app route,
// inside the same promise as the route's own chunk, so the existing Suspense
// fallback covers both — see `appPage` in `src/App.tsx`.

import generate from './generate.json';
import research from './research.json';
import train from './train.json';
import report from './report.json';
import admin from './admin.json';
import profile from './profile.json';
import campaigns from './campaigns.json';
import dashboard from './dashboard.json';
import problemReports from './problemReports.json';
import assistant from './assistant.json';

export default {
  generate,
  research,
  train,
  report,
  admin,
  profile,
  campaigns,
  dashboard,
  problemReports,
  assistant,
};
