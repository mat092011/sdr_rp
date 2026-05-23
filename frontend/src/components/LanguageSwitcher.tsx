import { useState, useEffect, useRef } from 'react';
import { useLocale } from '../contexts/LocaleContext';
import { LANGUAGE_LABELS, LANGUAGE_SHORT_LABELS, type SupportedLanguage } from '../i18n';

type Variant = 'dark' | 'inline' | 'plain';

interface Props {
  variant?: Variant;
  label?: string;
}

const dropdownItemStyle: React.CSSProperties = {
  display: 'block',
  width: '100%',
  textAlign: 'left',
  padding: '0.55rem 1rem',
  background: 'transparent',
  border: 'none',
  color: '#c8d8ff',
  fontFamily: 'Outfit, sans-serif',
  fontSize: '0.85rem',
  cursor: 'pointer',
  transition: 'background 0.15s',
};

export function LanguageSwitcher({ variant = 'dark', label }: Props) {
  const { language, setLanguage, supported } = useLocale();
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  if (variant === 'plain') {
    return (
      <select
        aria-label={label ?? 'Language'}
        value={language}
        onChange={(e) => setLanguage(e.target.value as SupportedLanguage)}
        className="w-full bg-gray-800 border border-gray-600 text-white rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
      >
        {supported.map((lang) => (
          <option key={lang} value={lang} style={{ background: '#030b1a', color: '#f0f4ff' }}>
            {LANGUAGE_LABELS[lang]}
          </option>
        ))}
      </select>
    );
  }

  const isInline = variant === 'inline';

  return (
    <div ref={wrapperRef} style={{ position: 'relative', display: 'inline-block' }}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={label ?? 'Language'}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          fontFamily: 'Outfit, sans-serif',
          fontWeight: 500,
          fontSize: isInline ? '0.75rem' : '0.85rem',
          padding: isInline ? '0.35rem 0.65rem' : '0.4rem 0.75rem',
          borderRadius: 10,
          background: open ? 'rgb(var(--brand-rgb) / 0.18)' : 'rgba(255,255,255,0.06)',
          color: '#f0f4ff',
          border: '1px solid rgb(var(--brand-rgb) / 0.2)',
          cursor: 'pointer',
          transition: 'all 0.2s ease',
        }}
      >
        <span aria-hidden="true">{LANGUAGE_SHORT_LABELS[language]}</span>
        <svg
          width="10"
          height="10"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }}
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {open && (
        <div
          style={{
            position: 'absolute',
            top: 'calc(100% + 6px)',
            right: 0,
            minWidth: 150,
            borderRadius: 10,
            background: 'rgba(8,18,40,0.97)',
            border: '1px solid rgb(var(--brand-rgb) / 0.18)',
            boxShadow: '0 8px 32px rgba(0,0,0,0.4)',
            overflow: 'hidden',
            zIndex: 200,
          }}
        >
          {supported.map((lang) => {
            const active = lang === language;
            return (
              <button
                key={lang}
                type="button"
                onClick={() => {
                  setLanguage(lang);
                  setOpen(false);
                }}
                style={{
                  ...dropdownItemStyle,
                  background: active ? 'rgb(var(--brand-rgb) / 0.16)' : 'transparent',
                  color: active ? '#f0f4ff' : dropdownItemStyle.color,
                }}
                onMouseEnter={(e) =>
                  ((e.currentTarget as HTMLElement).style.background = 'rgb(var(--brand-rgb) / 0.12)')
                }
                onMouseLeave={(e) =>
                  ((e.currentTarget as HTMLElement).style.background = active
                    ? 'rgb(var(--brand-rgb) / 0.16)'
                    : 'transparent')
                }
              >
                {LANGUAGE_LABELS[lang]}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
