import type { Config } from 'tailwindcss';

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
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
        },
        theme: {
          bg: 'var(--bg-base)',
          'bg-alpha': 'var(--bg-base-alpha)',
          text: 'var(--text-primary)',
          'text-secondary': 'var(--text-secondary)',
          panel: 'var(--bg-panel)',
          'panel-hover': 'var(--bg-panel-hover)',
          'panel-border': 'var(--bg-panel-border)',
          dropdown: 'var(--bg-dropdown)',
          primary: 'var(--brand-primary)',
          'primary-hover': 'var(--brand-primary-hover)',
          'alpha-10': 'var(--brand-alpha-10)',
          'alpha-15': 'var(--brand-alpha-15)',
          'alpha-20': 'var(--brand-alpha-20)',
          'alpha-25': 'var(--brand-alpha-25)',
          success: 'var(--status-success)',
          'success-bg': 'var(--status-success-bg)',
          warning: 'var(--status-warning)',
          'warning-bg': 'var(--status-warning-bg)',
          danger: 'var(--status-danger)',
          'danger-bg': 'var(--status-danger-bg)'
        }
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
} satisfies Config;
