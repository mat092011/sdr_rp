/* eslint-disable react-refresh/only-export-components -- build-time entry, never HMR'd */
import { StrictMode } from 'react';
import type { TFunction } from 'i18next';
import { prerenderToNodeStream } from 'react-dom/static';
import { StaticRouter } from 'react-router-dom/server';
import App from './App';
import i18n, { loadLanguage, type SupportedLanguage } from './i18n';
import type { MarketingRoute } from './i18n/routing';
import { buildHead, renderHeadTags, type HeadData } from './seo/meta';
import './index.css';

/**
 * Server entry for the build-time prerender of the marketing pages.
 *
 * `prerenderToNodeStream` is used rather than `renderToString` because `App`
 * code-splits its routes with `React.lazy`; only the prerender APIs wait for the
 * Suspense boundaries to resolve before producing the final HTML.
 */
export async function render(url: string, locale: SupportedLanguage): Promise<string> {
  // Pages are rendered one at a time, so mutating the shared instance is safe here.
  // Only English is bundled; the other three are loaded on demand, and the load
  // has to finish first or this page's HTML would come out full of raw keys.
  await loadLanguage(locale);
  await i18n.changeLanguage(locale);

  const { prelude } = await prerenderToNodeStream(
    <StrictMode>
      <StaticRouter location={url}>
        <App />
      </StaticRouter>
    </StrictMode>,
  );

  let html = '';
  for await (const chunk of prelude) {
    html += Buffer.isBuffer(chunk) ? chunk.toString('utf8') : String(chunk);
  }
  return html;
}

/** Landing-namespace translator for a locale — also used to build llms.txt. */
export function landingT(locale: SupportedLanguage): TFunction {
  return i18n.getFixedT(locale, 'landing');
}

/** Head data for one page, with the translator already bound. */
export function head(route: MarketingRoute, locale: SupportedLanguage): HeadData {
  return buildHead(route, locale, landingT(locale));
}

export { renderHeadTags };
export { MARKETING_ROUTES, allMarketingPages, localePath } from './i18n/routing';
export { SUPPORTED_LANGUAGES } from './i18n';
export { SITE_URL } from './seo/config';
