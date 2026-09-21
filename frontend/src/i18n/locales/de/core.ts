// The namespaces every visitor can reach: the marketing pages, the demo funnel and
// the sign-in screens. Split from `app.ts` so a reader of the landing page does not
// download the vocabulary of a product they have not signed into — see `../../index.ts`.

import common from './common.json';
import landing from './landing.json';
import demo from './demo.json';
import auth from './auth.json';

export default {
  common,
  landing,
  demo,
  auth,
};
