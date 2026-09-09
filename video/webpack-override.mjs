import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { enableTailwind } from '@remotion/tailwind-v4';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const own = (pkg) => path.join(HERE, 'node_modules', pkg);

/**
 * Tailwind, plus one copy of every library the scenes and the app share.
 *
 * WHY THE ALIASES. The scenes import components out of `frontend/src`, and
 * webpack resolves a module's dependencies from that module's own directory
 * upward — so `react-i18next` inside `TranscriptPanel` resolves to the frontend
 * workspace's copy while the `I18nextProvider` around it resolves to this
 * package's. Two copies, two React contexts, and the provider is invisible to the
 * component it is wrapping: the first render came out reading `session.warmth`
 * and `SESSION.YOU` where the strings should be, with react-i18next warning
 * `NO_I18NEXT_INSTANCE` once per composition.
 *
 * React is aliased for the same reason and a worse failure: two copies means two
 * hook dispatchers, and the second one to render throws.
 */
export const webpackOverride = (config) => {
  const c = enableTailwind(config);
  return {
    ...c,
    resolve: {
      ...c.resolve,
      alias: {
        ...c.resolve?.alias,
        react: own('react'),
        'react-dom': own('react-dom'),
        'react/jsx-runtime': own('react/jsx-runtime'),
        i18next: own('i18next'),
        'react-i18next': own('react-i18next'),
      },
    },
  };
};
