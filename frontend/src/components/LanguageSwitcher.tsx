import { useTranslation } from 'react-i18next';

type Lang = 'en' | 'de';

const LANGS: Lang[] = ['en', 'de'];

export function LanguageSwitcher() {
  const { i18n, t } = useTranslation();
  const current = (i18n.language?.slice(0, 2) as Lang) ?? 'en';

  const change = (lang: Lang) => {
    void i18n.changeLanguage(lang);
    localStorage.setItem('lang', lang);
  };

  return (
    <div
      title={t('language.switchTo')}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 2,
        padding: 2,
        borderRadius: 8,
        background: 'rgba(255,255,255,0.06)',
        border: '1px solid rgba(77,120,255,0.2)',
      }}
    >
      {LANGS.map((lang) => {
        const active = current === lang;
        return (
          <button
            key={lang}
            type="button"
            onClick={() => change(lang)}
            style={{
              fontFamily: 'Outfit, sans-serif',
              fontSize: '0.75rem',
              fontWeight: 600,
              padding: '0.25rem 0.55rem',
              borderRadius: 6,
              border: 'none',
              cursor: 'pointer',
              background: active ? 'rgba(77,120,255,0.28)' : 'transparent',
              color: active ? '#f0f4ff' : '#85a8ff',
              transition: 'background 0.15s, color 0.15s',
              textTransform: 'uppercase',
              letterSpacing: '0.03em',
            }}
          >
            {lang}
          </button>
        );
      })}
    </div>
  );
}
