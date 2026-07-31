import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { isSupportedLanguage, type SupportedLanguage } from '../i18n';
import { DEFAULT_LOCALE, type MarketingRoute } from '../i18n/routing';
import { SEO_TAG_ATTR, buildHead, renderHeadTags } from './meta';

/**
 * Keeps the document head in sync with the current marketing page.
 *
 * The prerendered HTML already carries the correct tags for the first paint; this
 * only matters after a client-side navigation or a language switch. It writes the
 * exact same markup, produced by the same `buildHead`, so the two can't diverge.
 */
export function Seo({ route }: { route: MarketingRoute }) {
  const { t, i18n } = useTranslation('landing');
  const locale: SupportedLanguage = isSupportedLanguage(i18n.language)
    ? i18n.language
    : DEFAULT_LOCALE;

  useEffect(() => {
    const head = buildHead(route, locale, t);
    const { tags } = renderHeadTags(head);

    document.title = head.title;
    document.documentElement.lang = locale;

    document.head.querySelectorAll(`[${SEO_TAG_ATTR}]`).forEach((node) => node.remove());
    const fragment = document.createElement('template');
    fragment.innerHTML = tags;
    document.head.append(fragment.content);
  }, [route, locale, t]);

  return null;
}
