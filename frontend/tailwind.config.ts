import type { Config } from 'tailwindcss';

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#f0f4ff',
          100: '#dce6ff',
          200: '#b9cdff',
          300: '#85a8ff',
          400: '#4d78ff',
          500: '#1a4dff',
          600: '#0033e6',
          700: '#0026b8',
          800: '#001f96',
          900: '#001a7a',
          // token-backed alias so `bg-brand/15` etc. resolve to the CSS var
          DEFAULT: 'rgb(var(--brand-rgb) / <alpha-value>)',
        },
        surface: {
          page: 'rgb(var(--surface-page) / <alpha-value>)',
          pageAlt: 'rgb(var(--surface-page-alt) / <alpha-value>)',
          card: 'rgb(var(--surface-card) / <alpha-value>)',
          input: 'rgb(var(--surface-input) / <alpha-value>)',
        },
        content: {
          primary: 'rgb(var(--text-primary) / <alpha-value>)',
          muted: 'rgb(var(--text-muted) / <alpha-value>)',
          secondary: 'rgb(var(--text-secondary) / <alpha-value>)',
          faint: 'rgb(var(--text-faint) / <alpha-value>)',
        },
        accent: 'rgb(var(--accent-rgb) / <alpha-value>)',
        ok: 'rgb(var(--ok-rgb) / <alpha-value>)',
        'ok-text': 'rgb(var(--ok-text) / <alpha-value>)',
        info: 'rgb(var(--info-rgb) / <alpha-value>)',
        warn: 'rgb(var(--warn-rgb) / <alpha-value>)',
        'warn-text': 'rgb(var(--warn-text) / <alpha-value>)',
        orange: 'rgb(var(--orange-rgb) / <alpha-value>)',
        bad: 'rgb(var(--bad-rgb) / <alpha-value>)',
        'bad-text': 'rgb(var(--bad-text) / <alpha-value>)',
        error: 'rgb(var(--error-rgb) / <alpha-value>)',
      },
      backdropBlur: {
        card: 'var(--blur-card)',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
} satisfies Config;
