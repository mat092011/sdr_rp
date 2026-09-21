// One locale's fourteen namespaces, in a single module so the bundler emits
// one chunk per language instead of one per namespace. Nothing imports this
// directly except `../../index.ts`, which loads it on demand — see the note
// there about why the dictionaries stopped being part of the entry chunk.

import common from './common.json';
import auth from './auth.json';
import landing from './landing.json';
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
import demo from './demo.json';

export default {
  common,
  auth,
  landing,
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
  demo,
};
